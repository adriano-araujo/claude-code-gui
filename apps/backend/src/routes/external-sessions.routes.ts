/**
 * Routes for unified session browsing (terminal + GUI sessions).
 *
 * - GET /api/all-sessions - list all sessions from ~/.claude/ + in-memory GUI
 * - GET /api/external-sessions/:id/history - parse JSONL and return chat messages
 * - GET /api/external-sessions/:id/watch - SSE stream watching a JSONL file for live updates
 */

import type { FastifyInstance } from 'fastify';
import type { SessionScanner, UnifiedSessionInfo } from '../services/session-scanner.js';
import {
  parseSessionJsonlFile,
  watchSessionJsonl,
} from '../services/jsonl-parser.js';

export function registerExternalSessionsRoutes(
  app: FastifyInstance,
  scanner: SessionScanner,
): void {
  /**
   * GET /api/all-sessions
   * Returns all sessions (GUI + terminal) in a unified list.
   */
  app.get('/api/all-sessions', async () => {
    const sessions = await scanner.scanAllSessions();
    return sessions;
  });

  /**
   * GET /api/external-sessions/:id/history
   * Parses the JSONL file for a given session and returns chat messages.
   */
  app.get<{ Params: { id: string } }>(
    '/api/external-sessions/:id/history',
    async (request, reply) => {
      const { id } = request.params;
      const sessions = await scanner.scanAllSessions();
      const session = sessions.find((s: UnifiedSessionInfo) => s.id === id);

      if (!session || !session.jsonlPath) {
        return reply.code(404).send({ error: 'Session not found' });
      }

      try {
        const history = await parseSessionJsonlFile(session.jsonlPath);
        return {
          sessionId: id,
          ...history,
          source: session.source,
          project: session.project,
          summary: session.summary,
        };
      } catch (err) {
        return reply.code(500).send({
          error: 'Failed to parse session history',
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    },
  );

  /**
   * GET /api/external-sessions/:id/watch
   * SSE stream that watches the JSONL file for new lines.
   * Emits message:complete and user message events as they appear.
   */
  app.get<{ Params: { id: string } }>(
    '/api/external-sessions/:id/watch',
    async (request, reply) => {
      const { id } = request.params;
      const sessions = await scanner.scanAllSessions();
      const session = sessions.find((s: UnifiedSessionInfo) => s.id === id);

      if (!session || !session.jsonlPath) {
        return reply.code(404).send({ error: 'Session not found' });
      }

      // Set up SSE headers
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      reply.raw.write(':connected\n\n');

      let idCounter = 0;
      const nextId = () => `watch-${++idCounter}-${Date.now()}`;

      const sendEvent = (event: string, data: unknown) => {
        try {
          reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        } catch {
          // Client disconnected
        }
      };

      const unsubscribe = watchSessionJsonl(session.jsonlPath, (lines) => {
        for (const line of lines) {
          if (line.type === 'user' && line.message) {
            const content = line.message.content;
            let text = '';
            if (typeof content === 'string') {
              text = content;
            } else if (Array.isArray(content)) {
              for (const block of content as Array<{ type: string; text?: string }>) {
                if (block.type === 'text' && block.text) text += block.text;
              }
            }
            if (text) {
              sendEvent('external:user-message', {
                sessionId: id,
                message: {
                  id: nextId(),
                  role: 'user',
                  content: text,
                  timestamp: line.timestamp ? new Date(line.timestamp).getTime() : Date.now(),
                  isStreaming: false,
                },
              });
            }
          } else if (line.type === 'assistant' && line.message) {
            const content = line.message.content;
            if (Array.isArray(content)) {
              let text = '';
              const toolCalls: Array<{
                id: string;
                name: string;
                input: Record<string, unknown>;
                status: string;
              }> = [];

              for (const block of content as Array<{
                type: string;
                text?: string;
                id?: string;
                name?: string;
                input?: Record<string, unknown>;
              }>) {
                if (block.type === 'text' && block.text) {
                  text += block.text;
                } else if (block.type === 'tool_use') {
                  toolCalls.push({
                    id: block.id ?? nextId(),
                    name: block.name ?? 'unknown',
                    input: block.input ?? {},
                    status: 'complete',
                  });
                }
              }

              if (text || toolCalls.length > 0) {
                sendEvent('external:assistant-message', {
                  sessionId: id,
                  message: {
                    id: nextId(),
                    role: 'assistant',
                    content: text,
                    timestamp: line.timestamp ? new Date(line.timestamp).getTime() : Date.now(),
                    isStreaming: false,
                    toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
                  },
                });
              }
            }
          } else if (line.type === 'result') {
            sendEvent('external:session-result', {
              sessionId: id,
              totalCostUsd: line.costUsd ?? line.totalCostUsd,
            });
          }
        }
      });

      // Cleanup on disconnect
      reply.raw.on('close', () => {
        unsubscribe();
      });

      // Prevent Fastify from closing the response
      await reply;
    },
  );
}
