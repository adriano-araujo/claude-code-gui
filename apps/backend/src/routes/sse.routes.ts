import type { FastifyInstance } from 'fastify';
import type { SSEEmitter } from '../services/sse-emitter.js';

/**
 * SSE streaming route:
 * - GET /api/sse/:sessionId - establish an SSE connection for a session
 */
export function registerSSERoutes(
  app: FastifyInstance,
  sseEmitter: SSEEmitter,
): void {
  app.get<{ Params: { sessionId: string } }>(
    '/api/sse/:sessionId',
    async (request, reply) => {
      const { sessionId } = request.params;

      // Register this client for SSE events.
      // The SSEEmitter handles setting headers and managing the connection.
      sseEmitter.addClient(sessionId, reply);

      // The connection stays open. Fastify must NOT send a response body
      // because we are writing raw SSE data through reply.raw.
      // We return reply to tell Fastify we handle the response ourselves.
      // The connection close event is handled inside SSEEmitter.addClient().

      // Prevent Fastify from closing the response
      await reply;
    },
  );
}
