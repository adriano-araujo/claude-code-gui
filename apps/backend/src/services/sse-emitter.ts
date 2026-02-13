import type { FastifyReply } from 'fastify';
import type { SSEEventName } from '@claude-gui/shared';

/**
 * Manages Server-Sent Event connections per session.
 * Each session can have multiple SSE clients connected simultaneously.
 */
export class SSEEmitter {
  /** sessionId -> set of active reply objects */
  private clients = new Map<string, Set<FastifyReply>>();

  /**
   * Register an SSE client for a session.
   * Sets the appropriate headers and stores the reply for future writes.
   */
  addClient(sessionId: string, reply: FastifyReply): void {
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable Nginx buffering if present
    });

    // Send an initial comment to establish the connection
    reply.raw.write(':connected\n\n');

    let sessionClients = this.clients.get(sessionId);
    if (!sessionClients) {
      sessionClients = new Set();
      this.clients.set(sessionId, sessionClients);
    }
    sessionClients.add(reply);

    // Cleanup on connection close
    reply.raw.on('close', () => {
      this.removeClient(sessionId, reply);
    });
  }

  /**
   * Remove a specific SSE client from a session.
   */
  removeClient(sessionId: string, reply: FastifyReply): void {
    const sessionClients = this.clients.get(sessionId);
    if (!sessionClients) return;

    sessionClients.delete(reply);
    if (sessionClients.size === 0) {
      this.clients.delete(sessionId);
    }
  }

  /**
   * Remove all SSE clients for a session.
   */
  removeAllClients(sessionId: string): void {
    const sessionClients = this.clients.get(sessionId);
    if (!sessionClients) return;

    for (const reply of sessionClients) {
      try {
        reply.raw.end();
      } catch {
        // Client may already be disconnected
      }
    }
    this.clients.delete(sessionId);
  }

  /**
   * Emit an SSE event to all clients of a specific session.
   */
  emit(sessionId: string, event: SSEEventName, data: unknown): void {
    const sessionClients = this.clients.get(sessionId);
    if (!sessionClients || sessionClients.size === 0) return;

    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    const disconnected: FastifyReply[] = [];

    for (const reply of sessionClients) {
      try {
        reply.raw.write(payload);
      } catch {
        disconnected.push(reply);
      }
    }

    // Clean up any disconnected clients
    for (const reply of disconnected) {
      sessionClients.delete(reply);
    }
    if (sessionClients.size === 0) {
      this.clients.delete(sessionId);
    }
  }

  /**
   * Broadcast an SSE event to all connected clients across all sessions.
   */
  emitAll(event: SSEEventName, data: unknown): void {
    for (const sessionId of this.clients.keys()) {
      this.emit(sessionId, event, data);
    }
  }

  /**
   * Check if a session has any connected SSE clients.
   */
  hasClients(sessionId: string): boolean {
    const sessionClients = this.clients.get(sessionId);
    return sessionClients !== undefined && sessionClients.size > 0;
  }
}
