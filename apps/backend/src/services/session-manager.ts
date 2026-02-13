import { nanoid } from 'nanoid';
import type { CreateSession, SessionInfo, PermissionResponse, MessageContentBlock } from '@claude-gui/shared';
import type { Session, PermissionResult } from '../types/internal.js';
import { SDKBridge, createMessageChannel } from './sdk-bridge.js';
import type { SSEEmitter } from './sse-emitter.js';

/**
 * Manages in-memory sessions. Each session wraps a Claude SDK query
 * and tracks its lifecycle (permissions, subagents, cost, etc.).
 */
export class SessionManager {
  private sessions = new Map<string, Session>();
  private sdkBridge = new SDKBridge();

  constructor(private sseEmitter: SSEEmitter) {}

  /**
   * Create a new session and start the SDK query.
   */
  async createSession(options: CreateSession): Promise<SessionInfo> {
    const id = nanoid();
    const messageChannel = createMessageChannel();
    const abortController = new AbortController();

    const session: Session = {
      id,
      status: 'idle',
      abortController,
      sdkBridge: this.sdkBridge,
      messageChannel,
      pendingPermissions: new Map(),
      activeSubagents: new Map(),
      model: options.model,
      cwd: options.cwd,
      totalCostUsd: 0,
      turnCount: 0,
      createdAt: Date.now(),
    };

    this.sessions.set(id, session);

    // Start the SDK session (non-blocking; the processing loop runs in background)
    await this.sdkBridge.startSession(session, options, this.sseEmitter, this);

    return this.toSessionInfo(session);
  }

  /**
   * Get a session by ID, or undefined if not found.
   */
  getSession(id: string): Session | undefined {
    return this.sessions.get(id);
  }

  /**
   * List all sessions as SessionInfo objects.
   */
  listSessions(): SessionInfo[] {
    return Array.from(this.sessions.values()).map((s) => this.toSessionInfo(s));
  }

  /**
   * Destroy a session: abort the SDK query, clean up pending permissions,
   * remove SSE clients, and delete from the map.
   */
  destroySession(id: string): boolean {
    const session = this.sessions.get(id);
    if (!session) return false;

    // Abort the SDK query
    session.abortController.abort();

    // Reject all pending permissions
    for (const pending of session.pendingPermissions.values()) {
      pending.resolve({ behavior: 'deny', message: 'Session destroyed' });
    }
    session.pendingPermissions.clear();
    session.activeSubagents.clear();

    // Remove SSE clients
    this.sseEmitter.removeAllClients(id);

    this.sessions.delete(id);
    return true;
  }

  /**
   * Send a user message into the session's streaming input generator.
   * This allows multi-turn conversation with the SDK.
   */
  sendMessage(sessionId: string, text: string, content?: MessageContentBlock[]): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.messageChannel.send(text, sessionId, content);
    session.status = 'running';
    return true;
  }

  /**
   * Interrupt a running session by aborting the SDK query.
   */
  interruptSession(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) return false;

    session.abortController.abort();

    // Reject all pending permissions
    for (const pending of session.pendingPermissions.values()) {
      pending.resolve({ behavior: 'deny', message: 'Session interrupted' });
    }
    session.pendingPermissions.clear();

    return true;
  }

  /**
   * Respond to a pending permission request from the SDK.
   */
  respondPermission(response: PermissionResponse): boolean {
    const session = this.sessions.get(response.sessionId);
    if (!session) return false;

    const pending = session.pendingPermissions.get(response.requestId);
    if (!pending) return false;

    // Build the result for the SDK's canUseTool callback
    let result: PermissionResult;

    if (response.behavior === 'allow') {
      result = {
        behavior: 'allow',
        updatedInput: response.updatedInput ?? pending.input,
      };
    } else {
      result = {
        behavior: 'deny',
        message: response.message ?? 'Permission denied by user',
      };
    }

    pending.resolve(result);
    session.pendingPermissions.delete(response.requestId);

    return true;
  }

  /**
   * Convert internal Session to public SessionInfo.
   */
  private toSessionInfo(session: Session): SessionInfo {
    return {
      id: session.id,
      status: session.status,
      model: session.model,
      cwd: session.cwd,
      createdAt: session.createdAt,
      totalCostUsd: session.totalCostUsd,
      turnCount: session.turnCount,
      activeSubagents: session.activeSubagents.size,
    };
  }
}
