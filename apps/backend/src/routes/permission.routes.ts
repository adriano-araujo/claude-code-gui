import type { FastifyInstance } from 'fastify';
import { PermissionResponseSchema, API } from '@claude-gui/shared';
import type { SessionManager } from '../services/session-manager.js';

/**
 * Permission route:
 * - POST /api/permission - respond to a permission request from the SDK
 */
export function registerPermissionRoutes(
  app: FastifyInstance,
  sessionManager: SessionManager,
): void {
  app.post(API.PERMISSION, async (request, reply) => {
    const parsed = PermissionResponseSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: 'Validation error',
        details: parsed.error.flatten().fieldErrors,
      });
    }

    const response = parsed.data;

    const session = sessionManager.getSession(response.sessionId);
    if (!session) {
      return reply.status(404).send({ error: 'Session not found' });
    }

    const resolved = sessionManager.respondPermission(response);
    if (!resolved) {
      return reply.status(404).send({ error: 'Permission request not found' });
    }

    return reply.send({ ok: true });
  });
}
