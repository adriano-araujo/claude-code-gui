import type { FastifyInstance } from 'fastify';
import { CreateSessionSchema, API } from '@claude-gui/shared';
import type { SessionManager } from '../services/session-manager.js';

/**
 * Session lifecycle routes:
 * - POST /api/sessions       - create a new session
 * - GET  /api/sessions       - list all sessions
 * - GET  /api/sessions/:id   - get session info
 * - DELETE /api/sessions/:id - destroy a session
 * - POST /api/sessions/:id/interrupt - interrupt a running session
 */
export function registerSessionRoutes(
  app: FastifyInstance,
  sessionManager: SessionManager,
): void {
  // Create session
  app.post(API.SESSIONS, async (request, reply) => {
    try {
      const parsed = CreateSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: 'Validation error',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const sessionInfo = await sessionManager.createSession(parsed.data);
      return reply.status(201).send(sessionInfo);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[SessionRoutes] Error creating session:', message);
      return reply.status(500).send({ error: 'Failed to create session', message });
    }
  });

  // List all sessions
  app.get(API.SESSIONS, async (_request, reply) => {
    const sessions = sessionManager.listSessions();
    return reply.send(sessions);
  });

  // Get session by ID
  app.get<{ Params: { id: string } }>(`${API.SESSIONS}/:id`, async (request, reply) => {
    const session = sessionManager.getSession(request.params.id);
    if (!session) {
      return reply.status(404).send({ error: 'Session not found' });
    }

    // Return public session info (same shape as listSessions items)
    return reply.send({
      id: session.id,
      status: session.status,
      model: session.model,
      cwd: session.cwd,
      createdAt: session.createdAt,
      totalCostUsd: session.totalCostUsd,
      turnCount: session.turnCount,
      activeSubagents: session.activeSubagents.size,
    });
  });

  // Destroy session
  app.delete<{ Params: { id: string } }>(`${API.SESSIONS}/:id`, async (request, reply) => {
    const destroyed = sessionManager.destroySession(request.params.id);
    if (!destroyed) {
      return reply.status(404).send({ error: 'Session not found' });
    }
    return reply.status(204).send();
  });

  // Interrupt session
  app.post<{ Params: { id: string } }>(
    `${API.SESSIONS}/:id/interrupt`,
    async (request, reply) => {
      const interrupted = sessionManager.interruptSession(request.params.id);
      if (!interrupted) {
        return reply.status(404).send({ error: 'Session not found' });
      }
      return reply.send({ ok: true });
    },
  );
}
