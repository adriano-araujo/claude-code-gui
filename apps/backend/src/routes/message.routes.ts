import type { FastifyInstance } from 'fastify';
import { SendMessageSchema, API } from '@claude-gui/shared';
import type { SessionManager } from '../services/session-manager.js';

/**
 * Message route:
 * - POST /api/message - send a user message into a running session
 */
export function registerMessageRoutes(
  app: FastifyInstance,
  sessionManager: SessionManager,
): void {
  app.post(API.MESSAGE, async (request, reply) => {
    const parsed = SendMessageSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Validation error',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const { sessionId, text, content } = parsed.data;

    const session = sessionManager.getSession(sessionId);
    if (!session) {
      return reply.status(404).send({ error: 'Session not found' });
    }

    const sent = sessionManager.sendMessage(sessionId, text ?? '', content);
    if (!sent) {
      return reply.status(500).send({ error: 'Failed to send message' });
    }

    return reply.send({ ok: true });
  });
}
