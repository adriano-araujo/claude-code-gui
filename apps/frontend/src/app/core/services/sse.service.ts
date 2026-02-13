import { Injectable, signal, computed, NgZone } from '@angular/core';
import {
  ChatMessage,
  ToolCall,
  SubagentInfo,
  ActivityEntry,
  PermissionRequest,
  SessionMeta,
  FileChangeEntry,
  TokenUsageInfo,
  TokenUsageData,
  API,
  SSE_EVENTS,
  SessionInitData,
  SessionResultData,
  SessionErrorData,
  MessageStreamData,
  MessageCompleteData,
  AgentStartData,
  AgentStreamData,
  AgentCompleteData,
  ToolStartData,
  ToolCompleteData,
  PermissionRequestData,
} from '../../models';

@Injectable({ providedIn: 'root' })
export class SSEService {
  private eventSource: EventSource | null = null;
  private idCounter = 0;

  /** All finalized chat messages. */
  readonly messages = signal<ChatMessage[]>([]);

  /** Text currently being streamed for the assistant response. */
  readonly streamingText = signal<string>('');

  /** Active and completed subagent instances. */
  readonly subagents = signal<SubagentInfo[]>([]);

  /** Chronological activity log entries. */
  readonly activityLog = signal<ActivityEntry[]>([]);

  /** The currently pending permission request, or null. */
  readonly permissionRequest = signal<PermissionRequest | null>(null);

  /** High-level session lifecycle status. */
  readonly sessionStatus = signal<string>('idle');

  /** Metadata received from session:init. */
  readonly sessionMeta = signal<SessionMeta | null>(null);

  /** Running total cost in USD. */
  readonly totalCost = signal<number>(0);

  /** Tracked file changes during the session. */
  readonly fileChanges = signal<FileChangeEntry[]>([]);

  /** Token usage information from the latest update. */
  readonly tokenUsage = signal<TokenUsageInfo | null>(null);

  /** Whether we're waiting for the first assistant response after a user message. */
  readonly isWaitingForResponse = signal<boolean>(false);

  /** Whether the assistant is currently streaming a response. */
  readonly isStreaming = computed(() => this.streamingText().length > 0);

  /** All messages including a virtual streaming/thinking message when applicable. */
  readonly displayMessages = computed(() => {
    const msgs = this.messages();
    const streaming = this.streamingText();

    if (streaming.length > 0) {
      const streamMsg: ChatMessage = {
        id: '__streaming__',
        role: 'assistant',
        content: streaming,
        timestamp: Date.now(),
        isStreaming: true,
      };
      return [...msgs, streamMsg];
    }

    // Show thinking indicator when waiting for assistant response
    if (this.isWaitingForResponse()) {
      const thinkingMsg: ChatMessage = {
        id: '__thinking__',
        role: 'assistant',
        content: '',
        timestamp: Date.now(),
        isStreaming: true,
      };
      return [...msgs, thinkingMsg];
    }

    return msgs;
  });

  /** Number of active (running) subagents. */
  readonly activeSubagentCount = computed(
    () => this.subagents().filter((s) => s.status === 'running').length
  );

  constructor(private ngZone: NgZone) {}

  /**
   * Open an SSE connection for the given session and start dispatching events.
   */
  connect(sessionId: string): void {
    this.disconnect();
    this.sessionStatus.set('running');

    const url = API.SSE(sessionId);
    const es = new EventSource(url);
    this.eventSource = es;

    const listen = (event: string, handler: (data: unknown) => void) => {
      es.addEventListener(event, ((e: MessageEvent) => {
        this.ngZone.run(() => {
          try {
            handler(JSON.parse(e.data));
          } catch {
            // Ignore malformed events
          }
        });
      }) as EventListener);
    };

    listen(SSE_EVENTS.SESSION_INIT, (d) => this.onSessionInit(d as SessionInitData));
    listen(SSE_EVENTS.MESSAGE_STREAM, (d) => this.onMessageStream(d as MessageStreamData));
    listen(SSE_EVENTS.MESSAGE_COMPLETE, (d) => this.onMessageComplete(d as MessageCompleteData));
    listen(SSE_EVENTS.AGENT_START, (d) => this.onAgentStart(d as AgentStartData));
    listen(SSE_EVENTS.AGENT_STREAM, (d) => this.onAgentStream(d as AgentStreamData));
    listen(SSE_EVENTS.AGENT_COMPLETE, (d) => this.onAgentComplete(d as AgentCompleteData));
    listen(SSE_EVENTS.TOOL_START, (d) => this.onToolStart(d as ToolStartData));
    listen(SSE_EVENTS.TOOL_COMPLETE, (d) => this.onToolComplete(d as ToolCompleteData));
    listen(SSE_EVENTS.PERMISSION_REQUEST, (d) => this.onPermissionRequest(d as PermissionRequestData));
    listen(SSE_EVENTS.SESSION_RESULT, (d) => this.onSessionResult(d as SessionResultData));
    listen(SSE_EVENTS.SESSION_ERROR, (d) => this.onSessionError(d as SessionErrorData));
    listen(SSE_EVENTS.TOKEN_USAGE, (d) => this.onTokenUsage(d as TokenUsageData));

    es.onerror = () => {
      this.ngZone.run(() => {
        if (this.sessionStatus() === 'running') {
          this.sessionStatus.set('error');
          this.addActivity('error', 'Connection lost', 'SSE connection to the server was interrupted.');
        }
      });
    };
  }

  /** Close the SSE connection if open. */
  disconnect(): void {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
  }

  /** Reset all signal state (for starting a fresh session). */
  clearMessages(): void {
    this.messages.set([]);
    this.streamingText.set('');
    this.subagents.set([]);
    this.activityLog.set([]);
    this.permissionRequest.set(null);
    this.sessionStatus.set('idle');
    this.isWaitingForResponse.set(false);
    this.sessionMeta.set(null);
    this.totalCost.set(0);
    this.fileChanges.set([]);
    this.tokenUsage.set(null);
    this.idCounter = 0;
  }

  /** Add a user-sent message to the local list. */
  addUserMessage(text: string, images?: Array<{ base64: string; mediaType: string }>): void {
    const msg: ChatMessage = {
      id: this.nextId(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
      isStreaming: false,
      images: images && images.length > 0 ? images : undefined,
    };
    this.messages.update((prev) => [...prev, msg]);
    this.sessionStatus.set('running');
    this.isWaitingForResponse.set(true);
  }

  // ── SSE Event Handlers ───────────────────────────────────────────

  private onSessionInit(data: SessionInitData): void {
    this.sessionMeta.set({
      model: data.model,
      tools: data.tools,
      cwd: data.cwd,
    });
    this.addActivity(
      'system',
      'Session initialized',
      `Model: ${data.model} | CWD: ${data.cwd} | Tools: ${data.tools.length} | Mode: ${data.permissionMode}`
    );
  }

  private onMessageStream(data: MessageStreamData): void {
    this.isWaitingForResponse.set(false);
    this.streamingText.update((prev) => prev + data.textDelta);
  }

  private onMessageComplete(data: MessageCompleteData): void {
    this.isWaitingForResponse.set(false);
    const currentText = this.streamingText();

    // Extract text content from content blocks
    let finalText = '';
    const toolCalls: ToolCall[] = [];

    for (const block of data.content) {
      if (block.type === 'text' && block.text) {
        finalText += block.text;
      } else if (block.type === 'tool_use') {
        toolCalls.push({
          id: block.id ?? this.nextId(),
          name: block.name ?? 'unknown',
          input: block.input ?? {},
          status: 'complete',
        });
      }
    }

    // Use streamed text if content blocks had no text
    if (!finalText && currentText) {
      finalText = currentText;
    }

    const msg: ChatMessage = {
      id: this.nextId(),
      role: 'assistant',
      content: finalText,
      timestamp: Date.now(),
      isStreaming: false,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    };
    this.messages.update((prev) => [...prev, msg]);
    this.streamingText.set('');
  }

  private onAgentStart(data: AgentStartData): void {
    const agent: SubagentInfo = {
      agentId: data.agentId,
      toolUseId: data.toolUseId,
      agentType: data.agentType,
      description: data.description,
      prompt: data.prompt,
      streamContent: '',
      costUsd: 0,
      durationMs: 0,
      status: 'running',
      startedAt: Date.now(),
    };
    this.subagents.update((prev) => [...prev, agent]);
    this.addActivity('agent', `Subagent started: ${data.agentType}`, data.description);
  }

  private onAgentStream(data: AgentStreamData): void {
    this.subagents.update((prev) =>
      prev.map((a) =>
        a.agentId === data.agentId
          ? { ...a, streamContent: a.streamContent + data.textDelta }
          : a
      )
    );
  }

  private onAgentComplete(data: AgentCompleteData): void {
    this.subagents.update((prev) =>
      prev.map((a) =>
        a.agentId === data.agentId
          ? {
              ...a,
              status: 'complete' as const,
              result: data.result,
              costUsd: data.costUsd,
              durationMs: data.durationMs,
            }
          : a
      )
    );
    this.addActivity(
      'agent',
      `Subagent completed`,
      `Agent ${data.agentId} finished (cost: $${data.costUsd.toFixed(4)}, ${(data.durationMs / 1000).toFixed(1)}s)`
    );
  }

  private onToolStart(data: ToolStartData): void {
    this.addActivity('tool', `Tool: ${data.toolName}`, JSON.stringify(data.input).slice(0, 200));

    // Track file operations
    this.trackFileChange(data.toolName, data.input);

    // Also track tool calls on the most recent assistant message
    const toolCall: ToolCall = {
      id: data.toolUseId,
      name: data.toolName,
      input: data.input,
      status: 'running',
    };
    this.messages.update((prev) => {
      const msgs = [...prev];
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === 'assistant') {
          const existing = msgs[i].toolCalls ?? [];
          msgs[i] = { ...msgs[i], toolCalls: [...existing, toolCall] };
          break;
        }
      }
      return msgs;
    });
  }

  private onToolComplete(data: ToolCompleteData): void {
    this.addActivity(
      'tool',
      `Tool completed: ${data.toolName}`,
      data.output.slice(0, 300)
    );

    this.messages.update((prev) => {
      const msgs = [...prev];
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i].role === 'assistant' && msgs[i].toolCalls) {
          const updatedCalls = msgs[i].toolCalls!.map((tc) =>
            tc.id === data.toolUseId
              ? { ...tc, status: 'complete' as const, output: data.output }
              : tc
          );
          msgs[i] = { ...msgs[i], toolCalls: updatedCalls };
          break;
        }
      }
      return msgs;
    });
  }

  private onPermissionRequest(data: PermissionRequestData): void {
    this.sessionStatus.set('waiting_permission');
    this.permissionRequest.set({
      requestId: data.requestId,
      toolName: data.toolName,
      input: data.input,
      isQuestion: data.isQuestion,
      questions: data.questions,
    });
    this.addActivity('permission', `Permission required: ${data.toolName}`, 'Waiting for user approval.');
  }

  private onSessionResult(data: SessionResultData): void {
    this.isWaitingForResponse.set(false);
    this.sessionStatus.set(data.isError ? 'error' : 'completed');
    this.totalCost.set(data.totalCostUsd);
    this.addActivity(
      'system',
      'Session completed',
      `Turns: ${data.numTurns} | Cost: $${data.totalCostUsd.toFixed(4)} | Duration: ${(data.durationMs / 1000).toFixed(1)}s`
    );
    // data.result duplicates the last message:complete text, skip it.
  }

  private onSessionError(data: SessionErrorData): void {
    this.isWaitingForResponse.set(false);
    this.sessionStatus.set('error');
    this.addActivity('error', 'Session error', data.message);
  }

  private onTokenUsage(data: TokenUsageData): void {
    this.tokenUsage.set({
      promptTokens: data.promptTokens,
      completionTokens: data.completionTokens,
      cacheReadTokens: data.cacheReadTokens,
      cacheWriteTokens: data.cacheWriteTokens,
      contextWindowUsed: data.contextWindowUsed,
      contextWindowMax: data.contextWindowMax,
    });
  }

  /** Clear the pending permission request after responding. */
  clearPermission(): void {
    this.permissionRequest.set(null);
    this.sessionStatus.set('running');
  }

  // ── Helpers ──────────────────────────────────────────────────────

  private trackFileChange(toolName: string, input: Record<string, unknown>): void {
    const toolToOp: Record<string, FileChangeEntry['operation']> = {
      Read: 'read', Edit: 'edit', Write: 'create',
      'mcp__docx-editor__inspect_document': 'read',
    };
    let filePath: string | undefined;
    let operation: FileChangeEntry['operation'] | undefined;
    if (toolToOp[toolName]) {
      operation = toolToOp[toolName];
      filePath = (input['file_path'] as string) || (input['filepath'] as string) || (input['path'] as string);
    } else if (toolName === 'Bash' || toolName === 'Glob' || toolName === 'Grep') { return; }
    if (!filePath || !operation) return;
    this.fileChanges.update((prev) => {
      const existing = prev.find((f) => f.path === filePath);
      if (existing) {
        return prev.map((f) => f.path === filePath
          ? { ...f, operation: operation!, timestamp: Date.now(), count: f.count + 1 } : f);
      }
      return [...prev, { path: filePath!, operation: operation!, timestamp: Date.now(), count: 1 }];
    });
  }

  private addActivity(
    type: ActivityEntry['type'],
    title: string,
    detail: string
  ): void {
    const entry: ActivityEntry = {
      id: this.nextId(),
      type,
      title,
      detail,
      timestamp: Date.now(),
    };
    this.activityLog.update((prev) => [...prev, entry]);
  }

  private nextId(): string {
    return `fe-${++this.idCounter}-${Date.now()}`;
  }
}
