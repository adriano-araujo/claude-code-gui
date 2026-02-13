import Fastify from 'fastify';
import cors from '@fastify/cors';
import { CORS_ORIGIN } from './config.js';
import { SSEEmitter } from './services/sse-emitter.js';
import { SessionManager } from './services/session-manager.js';
import { registerSessionRoutes } from './routes/session.routes.js';
import { registerMessageRoutes } from './routes/message.routes.js';
import { registerSSERoutes } from './routes/sse.routes.js';
import { registerPermissionRoutes } from './routes/permission.routes.js';
import { registerExternalSessionsRoutes } from './routes/external-sessions.routes.js';
import { SessionScanner } from './services/session-scanner.js';

/**
 * Factory that creates and configures the Fastify application.
 * Registers CORS, instantiates services, and wires up all routes.
 */
export async function createApp() {
  const app = Fastify({
    logger: true,
  });

  // Register CORS
  await app.register(cors, {
    origin: CORS_ORIGIN,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Instantiate services
  const sseEmitter = new SSEEmitter();
  const sessionManager = new SessionManager(sseEmitter);

  // Instantiate session scanner for unified browsing
  const sessionScanner = new SessionScanner(sessionManager);

  // Register routes
  registerSessionRoutes(app, sessionManager);
  registerMessageRoutes(app, sessionManager);
  registerSSERoutes(app, sseEmitter);
  registerPermissionRoutes(app, sessionManager);
  registerExternalSessionsRoutes(app, sessionScanner);

  // Health check
  app.get('/api/health', async () => {
    return { status: 'ok', timestamp: Date.now() };
  });

  return app;
}
