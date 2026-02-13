import { query } from '@anthropic-ai/claude-code';
import type {
  SDKMessage,
  Options as SDKOptions,
  PermissionResult as SDKPermissionResult,
  HookCallbackMatcher,
  HookInput,
  HookJSONOutput,
} from '@anthropic-ai/claude-code';
import { nanoid } from 'nanoid';
import { SSE_EVENTS } from '@claude-gui/shared';
import type { CreateSession } from '@claude-gui/shared';
import type {
  Session,
  SDKUserMessage,
  MessageChannel,
  TrackedSubagent,
} from '../types/internal.js';
import type { MessageContentBlock } from '@claude-gui/shared';
import type { SSEEmitter } from './sse-emitter.js';
import type { SessionManager } from './session-manager.js';

// -----------------------------------------------------------
// Message Channel factory
// -----------------------------------------------------------

/**
 * Creates a message channel that bridges imperative `send()` calls
 * to an async generator that the SDK consumes as streaming input.
 */
export function createMessageChannel(): MessageChannel {
  let resolver: ((msg: SDKUserMessage) => void) | null = null;

  async function* generator(): AsyncGenerator<SDKUserMessage, void, unknown> {
    while (true) {
      const msg = await new Promise<SDKUserMessage>((resolve) => {
        resolver = resolve;
      });
      resolver = null;
      yield msg;
    }
  }

  function send(text: string, sessionId: string, content?: MessageContentBlock[]): void {
    if (resolver) {
      let messageContent: string | Array<Record<string, unknown>>;

      if (content && content.length > 0) {
        // Build content blocks array for the SDK (supports text + image)
        messageContent = content.map((block) => {
          if (block.type === 'text') {
            return { type: 'text' as const, text: block.text };
          } else {
            return {
              type: 'image' as const,
              source: {
                type: 'base64' as const,
                media_type: block.source.media_type,
                data: block.source.data,
              },
            };
          }
        });
      } else {
        messageContent = text;
      }

      const msg: SDKUserMessage = {
        type: 'user',
        message: { role: 'user', content: messageContent as string },
        parent_tool_use_id: null,
        session_id: sessionId,
      };
      resolver(msg);
    }
  }

  const gen = generator();

  return {
    generator: gen,
    send,
  };
}

// -----------------------------------------------------------
// SDKBridge
// -----------------------------------------------------------

/**
 * Wraps the Claude Agent SDK, handling:
 * - Streaming input via message channel
 * - Permission requests via canUseTool
 * - Subagent tracking via hooks + tool_use detection
 * - Message processing loop that emits SSE events
 */
export class SDKBridge {
  /**
   * Start a new SDK session, wiring up the message channel,
   * permission handling, hooks, and the message processing loop.
   */
  async startSession(
    session: Session,
    options: CreateSession,
    sseEmitter: SSEEmitter,
    sessionManager: SessionManager,
  ): Promise<void> {
    const sessionId = session.id;
    session.status = 'running';

    // Build SDK options
    const sdkOptions: SDKOptions = {
      abortController: session.abortController,
      includePartialMessages: true,
    };

    if (options.cwd) {
      sdkOptions.cwd = options.cwd;
      session.cwd = options.cwd;
    }
    if (options.model) {
      sdkOptions.model = options.model;
      session.model = options.model;
    }
    if (options.systemPrompt) {
      sdkOptions.appendSystemPrompt = options.systemPrompt;
    }
    if (options.permissionMode) {
      sdkOptions.permissionMode = options.permissionMode as SDKOptions['permissionMode'];
    }
    if (options.maxTurns !== undefined) {
      sdkOptions.maxTurns = options.maxTurns;
    }
    if (options.allowedTools) {
      sdkOptions.allowedTools = options.allowedTools;
    }

    // canUseTool: emit permission request, wait for frontend response
    sdkOptions.canUseTool = async (
      toolName: string,
      input: Record<string, unknown>,
      callOptions: { signal: AbortSignal },
    ): Promise<SDKPermissionResult> => {
      const requestId = nanoid();

      // Detect AskUserQuestion pattern
      const isQuestion = toolName === 'AskUserQuestion';
      const questions = isQuestion ? (input['questions'] as Array<{
        question: string;
        options: Array<{ label: string; description: string }>;
      }> | undefined) : undefined;

      // Emit permission request to frontend
      sseEmitter.emit(sessionId, SSE_EVENTS.PERMISSION_REQUEST, {
        sessionId,
        requestId,
        toolName,
        input,
        isQuestion,
        questions,
      });

      // Track that we're waiting for permission
      const previousStatus = session.status;
      session.status = 'waiting_permission';

      // Create a promise that will be resolved when frontend responds
      const result = await new Promise<SDKPermissionResult>((resolve) => {
        session.pendingPermissions.set(requestId, {
          requestId,
          toolName,
          input,
          resolve: (r) => {
            if (r.behavior === 'allow') {
              resolve({ behavior: 'allow', updatedInput: r.updatedInput ?? input });
            } else {
              resolve({ behavior: 'deny', message: r.message ?? 'Denied by user' });
            }
          },
        });

        // Also handle abort signal
        const onAbort = () => {
          session.pendingPermissions.delete(requestId);
          resolve({ behavior: 'deny', message: 'Session was interrupted' });
        };
        callOptions.signal.addEventListener('abort', onAbort, { once: true });
      });

      // Restore status
      session.status = previousStatus === 'waiting_permission' ? 'running' : previousStatus;

      return result;
    };

    // Hooks for subagent tracking (only SubagentStop exists in the SDK)
    const subagentStopHook: HookCallbackMatcher = {
      hooks: [
        async (
          _input: HookInput,
          _toolUseID: string | undefined,
          _options: { signal: AbortSignal },
        ): Promise<HookJSONOutput> => {
          // SubagentStop is informational - we track completion via tool_result
          return {};
        },
      ],
    };

    sdkOptions.hooks = {
      SubagentStop: [subagentStopHook],
    };

    // Start the SDK query with the streaming input generator
    const sdkQuery = query({
      prompt: session.messageChannel.generator,
      options: sdkOptions,
    });

    // Run the message processing loop (fire-and-forget, errors handled inside)
    this.processMessages(sessionId, sdkQuery, sseEmitter, sessionManager).catch(
      (err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`[SDKBridge] Unhandled error in processMessages for session ${sessionId}:`, message);
        sseEmitter.emit(sessionId, SSE_EVENTS.SESSION_ERROR, {
          sessionId,
          message,
        });
        session.status = 'error';
      },
    );
  }

  /**
   * Consume the async generator from the SDK and translate each message
   * into SSE events for the frontend.
   */
  private async processMessages(
    sessionId: string,
    generator: AsyncGenerator<SDKMessage, void>,
    sseEmitter: SSEEmitter,
    sessionManager: SessionManager,
  ): Promise<void> {
    const session = sessionManager.getSession(sessionId);
    if (!session) return;

    // Track tool_use_id -> toolName for correlating tool_result blocks
    const toolUseNames = new Map<string, string>();
    // Track tool_use_ids that are subagent (Task) calls
    const subagentToolUseIds = new Set<string>();

    try {
      for await (const message of generator) {
        // Re-fetch session in case it was destroyed
        const currentSession = sessionManager.getSession(sessionId);
        if (!currentSession) break;

        switch (message.type) {
          case 'system': {
            if ('subtype' in message && message.subtype === 'init') {
              const sysMsg = message as Record<string, unknown>;
              sseEmitter.emit(sessionId, SSE_EVENTS.SESSION_INIT, {
                sessionId,
                model: (sysMsg['model'] as string) ?? 'unknown',
                tools: (sysMsg['tools'] as string[]) ?? [],
                cwd: (sysMsg['cwd'] as string) ?? process.cwd(),
                mcpServers: (sysMsg['mcp_servers'] as Array<{ name: string; status: string }>) ?? [],
                permissionMode: (sysMsg['permissionMode'] as string) ?? 'default',
              });

              // Update session with model info from SDK
              if (sysMsg['model']) currentSession.model = sysMsg['model'] as string;
              if (sysMsg['cwd']) currentSession.cwd = sysMsg['cwd'] as string;
            }
            break;
          }

          case 'stream_event': {
            const streamMsg = message as {
              type: 'stream_event';
              event: Record<string, unknown>;
              parent_tool_use_id: string | null;
              uuid: string;
            };
            const evt = streamMsg.event;

            if (evt['type'] === 'content_block_delta') {
              const delta = evt['delta'] as Record<string, unknown> | undefined;
              if (delta && delta['type'] === 'text_delta') {
                const textDelta = delta['text'] as string;

                if (streamMsg.parent_tool_use_id === null) {
                  // Main assistant text
                  sseEmitter.emit(sessionId, SSE_EVENTS.MESSAGE_STREAM, {
                    sessionId,
                    textDelta,
                  });
                } else {
                  // Subagent text - find the tracked subagent by toolUseId
                  const subagent = currentSession.activeSubagents.get(streamMsg.parent_tool_use_id);
                  if (subagent) {
                    sseEmitter.emit(sessionId, SSE_EVENTS.AGENT_STREAM, {
                      sessionId,
                      agentId: subagent.agentId,
                      toolUseId: subagent.toolUseId,
                      textDelta,
                    });
                  } else {
                    // Unknown parent - still emit as agent stream
                    sseEmitter.emit(sessionId, SSE_EVENTS.AGENT_STREAM, {
                      sessionId,
                      agentId: streamMsg.parent_tool_use_id,
                      toolUseId: streamMsg.parent_tool_use_id,
                      textDelta,
                    });
                  }
                }
              }
            } else if (evt['type'] === 'content_block_start') {
              const block = evt['content_block'] as Record<string, unknown> | undefined;

              if (block && block['type'] === 'tool_use' && block['id'] && block['name']) {
                const blockId = block['id'] as string;
                const blockName = block['name'] as string;

                // Track the tool_use_id -> name mapping
                toolUseNames.set(blockId, blockName);

                if (blockName === 'Task') {
                  // This is a subagent call
                  subagentToolUseIds.add(blockId);
                  const agentId = nanoid();
                  const input = (block['input'] as Record<string, unknown>) ?? {};
                  const description = typeof input['description'] === 'string'
                    ? input['description']
                    : blockName;
                  const prompt = typeof input['prompt'] === 'string'
                    ? input['prompt']
                    : '';

                  const tracked: TrackedSubagent = {
                    agentId,
                    toolUseId: blockId,
                    parentToolUseId: streamMsg.parent_tool_use_id,
                    description,
                    prompt,
                    startedAt: Date.now(),
                  };
                  currentSession.activeSubagents.set(blockId, tracked);

                  sseEmitter.emit(sessionId, SSE_EVENTS.AGENT_START, {
                    sessionId,
                    agentId,
                    toolUseId: blockId,
                    agentType: typeof input['subagent_type'] === 'string' ? input['subagent_type'] : 'Task',
                    description,
                    prompt,
                  });
                } else {
                  // Regular tool start
                  sseEmitter.emit(sessionId, SSE_EVENTS.TOOL_START, {
                    sessionId,
                    toolUseId: blockId,
                    toolName: blockName,
                    input: (block['input'] as Record<string, unknown>) ?? {},
                  });
                }
              }
            }
            break;
          }

          case 'assistant': {
            const assistantMsg = message as {
              type: 'assistant';
              message: { content: Array<Record<string, unknown>> };
              parent_tool_use_id: string | null;
              uuid: string;
            };
            const contentBlocks = assistantMsg.message.content;

            if (assistantMsg.parent_tool_use_id === null) {
              // Main assistant message complete
              const serializedContent = contentBlocks.map((block) => {
                if (block['type'] === 'text') {
                  return { type: 'text' as const, text: block['text'] as string };
                } else if (block['type'] === 'tool_use') {
                  return {
                    type: 'tool_use' as const,
                    id: block['id'] as string,
                    name: block['name'] as string,
                    input: (block['input'] as Record<string, unknown>) ?? {},
                  };
                } else if (block['type'] === 'tool_result') {
                  const content = typeof block['content'] === 'string'
                    ? block['content']
                    : JSON.stringify(block['content']);
                  return {
                    type: 'tool_result' as const,
                    tool_use_id: block['tool_use_id'] as string,
                    content,
                  };
                }
                return { type: block['type'] as string, text: '' };
              });

              sseEmitter.emit(sessionId, SSE_EVENTS.MESSAGE_COMPLETE, {
                sessionId,
                content: serializedContent,
              });

              currentSession.turnCount++;
            }

            // Check content blocks for tool_result that correspond to subagents or regular tools
            for (const block of contentBlocks) {
              if (block['type'] === 'tool_result') {
                const toolUseId = block['tool_use_id'] as string;
                const content = typeof block['content'] === 'string'
                  ? block['content']
                  : JSON.stringify(block['content']);

                if (subagentToolUseIds.has(toolUseId)) {
                  // Subagent completed
                  const tracked = currentSession.activeSubagents.get(toolUseId);
                  const durationMs = tracked ? Date.now() - tracked.startedAt : 0;

                  sseEmitter.emit(sessionId, SSE_EVENTS.AGENT_COMPLETE, {
                    sessionId,
                    agentId: tracked?.agentId ?? toolUseId,
                    toolUseId,
                    result: content,
                    costUsd: 0, // Cost only available at session level
                    durationMs,
                  });

                  currentSession.activeSubagents.delete(toolUseId);
                  subagentToolUseIds.delete(toolUseId);
                } else {
                  // Regular tool completed
                  const toolName = toolUseNames.get(toolUseId) ?? 'unknown';

                  sseEmitter.emit(sessionId, SSE_EVENTS.TOOL_COMPLETE, {
                    sessionId,
                    toolUseId,
                    toolName,
                    output: content,
                  });
                }
              }
            }
            break;
          }

          case 'result': {
            const resultMsg = message as Record<string, unknown>;
            const isError = resultMsg['subtype'] !== 'success';

            currentSession.totalCostUsd = (resultMsg['total_cost_usd'] as number) ?? 0;
            currentSession.turnCount = (resultMsg['num_turns'] as number) ?? currentSession.turnCount;
            currentSession.status = isError ? 'error' : 'completed';

            const usage = resultMsg['usage'] as Record<string, number> | undefined;

            const inputTokens = usage?.['input_tokens'] ?? 0;
            const outputTokens = usage?.['output_tokens'] ?? 0;
            const cacheReadTokens = usage?.['cache_read_input_tokens'] ?? 0;
            const cacheWriteTokens = usage?.['cache_creation_input_tokens'] ?? 0;

            sseEmitter.emit(sessionId, SSE_EVENTS.SESSION_RESULT, {
              sessionId,
              totalCostUsd: (resultMsg['total_cost_usd'] as number) ?? 0,
              durationMs: (resultMsg['duration_ms'] as number) ?? 0,
              numTurns: (resultMsg['num_turns'] as number) ?? 0,
              isError,
              result: resultMsg['result'] as string | undefined,
              errors: resultMsg['errors'] as string[] | undefined,
              usage: {
                inputTokens,
                outputTokens,
                cacheReadTokens,
                cacheWriteTokens,
              },
            });

            // Emit token:usage event with detailed usage information
            const promptTokens = inputTokens + cacheReadTokens + cacheWriteTokens;
            const completionTokens = outputTokens;
            const totalTokens = promptTokens + completionTokens;
            const contextWindowMax = (resultMsg['context_window_max'] as number) ?? 200000;
            const contextWindowUsed = (resultMsg['context_window_used'] as number) ?? totalTokens;

            sseEmitter.emit(sessionId, SSE_EVENTS.TOKEN_USAGE, {
              sessionId,
              promptTokens,
              completionTokens,
              totalTokens,
              cacheReadTokens,
              cacheWriteTokens,
              contextWindowUsed,
              contextWindowMax,
            });
            break;
          }

          default:
            // Unknown message type (user, user_replay, compact_boundary), ignore
            break;
        }
      }
    } catch (err: unknown) {
      const currentSession = sessionManager.getSession(sessionId);
      if (!currentSession) return;

      // AbortError is expected when session is interrupted
      if (err instanceof Error && err.name === 'AbortError') {
        currentSession.status = 'completed';
        sseEmitter.emit(sessionId, SSE_EVENTS.SESSION_RESULT, {
          sessionId,
          totalCostUsd: currentSession.totalCostUsd,
          durationMs: 0,
          numTurns: currentSession.turnCount,
          isError: false,
          result: 'Session interrupted by user',
          usage: {
            inputTokens: 0,
            outputTokens: 0,
            cacheReadTokens: 0,
            cacheWriteTokens: 0,
          },
        });
        return;
      }

      const errMessage = err instanceof Error ? err.message : String(err);
      currentSession.status = 'error';
      sseEmitter.emit(sessionId, SSE_EVENTS.SESSION_ERROR, {
        sessionId,
        message: errMessage,
      });
    }
  }
}
