import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  API,
  CreateSessionOptions,
  SessionInfo,
  PermissionResponse,
  SessionTabInfo,
  ChatMessage,
  SubagentInfo,
  ActivityEntry,
  FileChangeEntry,
  TokenUsageInfo,
  UnifiedSessionInfo,
  ExternalSessionHistory,
} from '../../models';
import { SSEService } from './sse.service';

interface SessionSnapshot {
  messages: ChatMessage[];
  streamingText: string;
  subagents: SubagentInfo[];
  activityLog: ActivityEntry[];
  fileChanges: FileChangeEntry[];
  tokenUsage: TokenUsageInfo | null;
  totalCost: number;
}

interface WorkspaceState {
  tabs: SessionTabInfo[];
  activeSessionId: string | null;
  leftPanelWidth: number;
  topRightPanelHeight: number;
  showFileTree: boolean;
}

@Injectable({ providedIn: 'root' })
export class SessionService {
  private static readonly STATE_KEY = 'claude-gui:workspace-state';

  private http = inject(HttpClient);
  private sse = inject(SSEService);

  /** The ID of the currently active session. */
  readonly currentSessionId = signal<string | null>(null);

  /** Full session info from the backend. */
  readonly sessionInfo = signal<SessionInfo | null>(null);

  /** Whether a createSession call is in flight. */
  readonly isCreating = signal<boolean>(false);

  readonly sessionTabs = signal<SessionTabInfo[]>([]);

  /** All unified sessions (terminal + GUI) from the backend scanner. */
  readonly allSessions = signal<UnifiedSessionInfo[]>([]);

  /** Whether the initial session list fetch is still in progress. */
  readonly isLoadingSessions = signal<boolean>(true);

  /** Whether the current session is read-only (external/terminal). */
  readonly isReadOnly = signal<boolean>(false);

  /** Polling interval for all-sessions. */
  private allSessionsInterval: ReturnType<typeof setInterval> | null = null;

  /** EventSource for watching external sessions. */
  private externalWatchSource: EventSource | null = null;

  private sessionMessageCache = new Map<string, SessionSnapshot>();

  /**
   * Create a new Claude session, connect the SSE stream, and set as active.
   */
  async createSession(opts: CreateSessionOptions = {}): Promise<SessionInfo> {
    this.isCreating.set(true);
    try {
      // Save existing session state before switching
      this.saveCurrentSessionState();

      // Tear down any existing session connection
      this.sse.disconnect();
      this.sse.clearMessages();

      const info = await firstValueFrom(
        this.http.post<SessionInfo>(API.SESSIONS, opts)
      );

      this.currentSessionId.set(info.id);
      this.sessionInfo.set(info);

      // Reset read-only mode for GUI sessions
      this.isReadOnly.set(false);
      this.disconnectExternalWatch();

      // Open the SSE stream for real-time events
      this.sse.connect(info.id);

      // Add session tab
      this.addSessionTab(info);

      return info;
    } finally {
      this.isCreating.set(false);
    }
  }

  /**
   * List all known sessions on the backend.
   */
  async listSessions(): Promise<SessionInfo[]> {
    return firstValueFrom(this.http.get<SessionInfo[]>(API.SESSIONS));
  }

  /**
   * Get full info for a single session.
   */
  async getSession(id: string): Promise<SessionInfo> {
    const info = await firstValueFrom(
      this.http.get<SessionInfo>(API.SESSION(id))
    );
    if (id === this.currentSessionId()) {
      this.sessionInfo.set(info);
    }
    return info;
  }

  /**
   * Permanently destroy a session on the backend.
   */
  async destroySession(id: string): Promise<void> {
    await firstValueFrom(this.http.delete(API.SESSION(id)));
    if (id === this.currentSessionId()) {
      this.sse.disconnect();
      this.sse.clearMessages();
      this.currentSessionId.set(null);
      this.sessionInfo.set(null);
    }
  }

  /**
   * Send a SIGINT-style interrupt to a running session.
   */
  async interruptSession(id: string): Promise<void> {
    await firstValueFrom(this.http.post(API.SESSION_INTERRUPT(id), {}));
  }

  /**
   * Send a user message to the active session.
   */
  async sendMessage(sessionId: string, text: string, images?: Array<{ base64: string; mediaType: string }>): Promise<void> {
    this.sse.addUserMessage(text, images);
    await firstValueFrom(
      this.http.post(API.MESSAGE, { sessionId, text })
    );
  }

  /**
   * Respond to a pending permission request.
   */
  async respondPermission(response: PermissionResponse): Promise<void> {
    await firstValueFrom(
      this.http.post(API.PERMISSION, response)
    );
    this.sse.clearPermission();
  }

  /**
   * Connect to an existing session (e.g. page reload / session picker).
   */
  async reconnectSession(id: string): Promise<void> {
    this.sse.disconnect();
    this.sse.clearMessages();
    const info = await this.getSession(id);
    this.currentSessionId.set(id);
    this.sessionInfo.set(info);
    this.sse.connect(id);
  }

  /** Switch to an existing session tab. */
  async switchSession(sessionId: string): Promise<void> {
    if (sessionId === this.currentSessionId()) return;
    this.saveCurrentSessionState();
    this.sse.disconnect();
    this.disconnectExternalWatch();
    this.sse.clearMessages();

    // Check if this is an external session
    const allSessions = this.allSessions();
    const externalSession = allSessions.find((s) => s.id === sessionId && s.source === 'terminal');

    if (externalSession) {
      await this.loadExternalSession(externalSession);
      return;
    }

    // Regular GUI session
    this.isReadOnly.set(false);
    const cached = this.sessionMessageCache.get(sessionId);
    if (cached) {
      this.restoreSessionState(cached);
    }
    const info = await this.getSession(sessionId);
    this.currentSessionId.set(sessionId);
    this.sessionInfo.set(info);
    this.sse.connect(sessionId);
  }

  /** Add a new session tab. */
  addSessionTab(info: SessionInfo): void {
    const tab: SessionTabInfo = {
      id: info.id,
      label: this.shortenPath(info.cwd || 'Session'),
      status: info.status,
      cwd: info.cwd,
      model: info.model,
      createdAt: info.createdAt,
    };
    this.sessionTabs.update((prev) => [...prev.filter((t) => t.id !== info.id), tab]);
  }

  /** Remove a session tab. */
  removeSessionTab(sessionId: string): void {
    this.sessionTabs.update((prev) => prev.filter((t) => t.id !== sessionId));
    this.sessionMessageCache.delete(sessionId);
  }

  // ── External Sessions ───────────────────────────────────────────

  /** Fetch all sessions (terminal + GUI) from the backend. */
  async fetchAllSessions(): Promise<UnifiedSessionInfo[]> {
    try {
      const sessions = await firstValueFrom(
        this.http.get<UnifiedSessionInfo[]>(API.ALL_SESSIONS)
      );
      this.allSessions.set(sessions);
      return sessions;
    } finally {
      this.isLoadingSessions.set(false);
    }
  }

  /** Start polling for all sessions every 10 seconds. */
  startAllSessionsPolling(): void {
    if (this.allSessionsInterval) return;
    this.fetchAllSessions().catch(() => {});
    this.allSessionsInterval = setInterval(() => {
      this.fetchAllSessions().catch(() => {});
    }, 10_000);
  }

  /** Stop polling for all sessions. */
  stopAllSessionsPolling(): void {
    if (this.allSessionsInterval) {
      clearInterval(this.allSessionsInterval);
      this.allSessionsInterval = null;
    }
  }

  /**
   * Load an external (terminal) session: fetch history, display messages,
   * and connect live watch if active.
   */
  async loadExternalSession(sessionInfo: UnifiedSessionInfo): Promise<void> {
    // Save current session state before switching
    this.saveCurrentSessionState();
    this.disconnectExternalWatch();

    this.sse.disconnect();
    this.sse.clearMessages();
    this.isReadOnly.set(true);

    try {
      const history = await firstValueFrom(
        this.http.get<ExternalSessionHistory>(API.EXTERNAL_HISTORY(sessionInfo.id))
      );

      // Populate SSE service with parsed messages
      this.sse.messages.set(history.messages);
      if (history.model) {
        this.sse.sessionMeta.set({
          model: history.model,
          tools: [],
          cwd: history.cwd || sessionInfo.cwd || '',
        });
      }
      if (history.totalCost) {
        this.sse.totalCost.set(history.totalCost);
      }
      this.sse.sessionStatus.set(sessionInfo.status === 'active' ? 'running' : 'completed');

      this.currentSessionId.set(sessionInfo.id);
      this.sessionInfo.set({
        id: sessionInfo.id,
        status: sessionInfo.status === 'active' ? 'running' : 'completed',
        model: history.model,
        cwd: history.cwd || sessionInfo.cwd,
        createdAt: new Date(sessionInfo.created).getTime(),
        totalCostUsd: history.totalCost || 0,
        turnCount: sessionInfo.messageCount,
        activeSubagents: 0,
      });

      // Add tab
      this.addExternalSessionTab(sessionInfo);

      // If session is active, connect live watch
      if (sessionInfo.status === 'active') {
        this.connectExternalWatch(sessionInfo.id);
      }
    } catch (err) {
      console.error('Failed to load external session:', err);
      this.isReadOnly.set(false);
    }
  }

  /** Add a tab for an external session. */
  private addExternalSessionTab(info: UnifiedSessionInfo): void {
    const label = info.source === 'terminal'
      ? `[T] ${info.summary || this.shortenPath(info.cwd || 'Terminal')}`
      : info.summary || this.shortenPath(info.cwd || 'Session');
    const tab: SessionTabInfo = {
      id: info.id,
      label,
      status: info.status === 'active' ? 'running' : 'completed',
      cwd: info.cwd,
      model: info.model,
      createdAt: new Date(info.created).getTime(),
    };
    this.sessionTabs.update((prev) => [...prev.filter((t) => t.id !== info.id), tab]);
  }

  /** Connect EventSource to watch an external session for live updates. */
  private connectExternalWatch(sessionId: string): void {
    this.disconnectExternalWatch();
    const url = API.EXTERNAL_WATCH(sessionId);
    const es = new EventSource(url);
    this.externalWatchSource = es;

    es.addEventListener('external:user-message', ((e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        this.sse.messages.update((prev) => [...prev, data.message]);
      } catch {}
    }) as EventListener);

    es.addEventListener('external:assistant-message', ((e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        this.sse.messages.update((prev) => [...prev, data.message]);
      } catch {}
    }) as EventListener);

    es.addEventListener('external:session-result', ((e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        this.sse.sessionStatus.set('completed');
        if (data.totalCostUsd) {
          this.sse.totalCost.set(data.totalCostUsd);
        }
      } catch {}
    }) as EventListener);

    es.onerror = () => {
      // Silently handle connection errors for external watch
    };
  }

  /** Disconnect the external session watcher. */
  private disconnectExternalWatch(): void {
    if (this.externalWatchSource) {
      this.externalWatchSource.close();
      this.externalWatchSource = null;
    }
  }

  /** Close an external session tab (no backend destroy needed). */
  closeExternalTab(sessionId: string): void {
    this.sessionTabs.update((prev) => prev.filter((t) => t.id !== sessionId));
    this.sessionMessageCache.delete(sessionId);
    if (sessionId === this.currentSessionId()) {
      this.disconnectExternalWatch();
      this.isReadOnly.set(false);
      this.sse.clearMessages();
      this.currentSessionId.set(null);
      this.sessionInfo.set(null);
      const tabs = this.sessionTabs();
      if (tabs.length > 0) {
        this.switchSession(tabs[0].id);
      }
    }
  }

  private saveCurrentSessionState(): void {
    const sid = this.currentSessionId();
    if (!sid) return;
    this.sessionMessageCache.set(sid, {
      messages: this.sse.messages(),
      streamingText: this.sse.streamingText(),
      subagents: this.sse.subagents(),
      activityLog: this.sse.activityLog(),
      fileChanges: this.sse.fileChanges(),
      tokenUsage: this.sse.tokenUsage(),
      totalCost: this.sse.totalCost(),
    });
    this.sessionTabs.update((prev) =>
      prev.map((t) => t.id === sid ? { ...t, status: this.sse.sessionStatus() } : t)
    );
  }

  private restoreSessionState(snapshot: SessionSnapshot): void {
    this.sse.messages.set(snapshot.messages);
    this.sse.streamingText.set(snapshot.streamingText);
    this.sse.subagents.set(snapshot.subagents);
    this.sse.activityLog.set(snapshot.activityLog);
    this.sse.fileChanges.set(snapshot.fileChanges);
    this.sse.tokenUsage.set(snapshot.tokenUsage);
    this.sse.totalCost.set(snapshot.totalCost);
  }

  // ── Workspace State Persistence ──────────────────────────────────

  /** Save current workspace state to localStorage. */
  saveWorkspaceState(uiState: { leftPanelWidth: number; topRightPanelHeight: number; showFileTree: boolean }): void {
    try {
      const state: WorkspaceState = {
        tabs: this.sessionTabs(),
        activeSessionId: this.currentSessionId(),
        leftPanelWidth: uiState.leftPanelWidth,
        topRightPanelHeight: uiState.topRightPanelHeight,
        showFileTree: uiState.showFileTree,
      };
      localStorage.setItem(SessionService.STATE_KEY, JSON.stringify(state));
    } catch {
      // localStorage full or unavailable
    }
  }

  /** Load workspace state from localStorage. Returns null if not found. */
  loadWorkspaceState(): WorkspaceState | null {
    try {
      const raw = localStorage.getItem(SessionService.STATE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.tabs)) return null;
      return parsed as WorkspaceState;
    } catch {
      return null;
    }
  }

  /** Restore session tabs and reconnect to the active session. */
  async restoreWorkspace(): Promise<WorkspaceState | null> {
    const state = this.loadWorkspaceState();
    if (!state || state.tabs.length === 0) return state;

    // Restore tabs
    this.sessionTabs.set(state.tabs);

    // Try to reconnect to the active session
    if (state.activeSessionId) {
      const tab = state.tabs.find((t) => t.id === state.activeSessionId);
      if (tab) {
        try {
          // Check if it's a terminal session (label starts with [T])
          const isTerminal = tab.label.startsWith('[T]');
          if (isTerminal) {
            // Terminal sessions need to be loaded from all-sessions after fetch
            this.currentSessionId.set(state.activeSessionId);
          } else {
            await this.reconnectSession(state.activeSessionId);
          }
        } catch {
          // Session no longer exists, remove the tab
          this.sessionTabs.update((prev) => prev.filter((t) => t.id !== state.activeSessionId));
        }
      }
    }

    return state;
  }

  private shortenPath(path: string): string {
    if (!path) return 'Session';
    const parts = path.replace(/\\/g, '/').split('/');
    return parts[parts.length - 1] || 'Session';
  }
}
