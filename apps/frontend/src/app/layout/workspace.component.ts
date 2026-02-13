import {
  Component,
  inject,
  signal,
  computed,
  effect,
  ChangeDetectionStrategy,
  ElementRef,
  ViewChild,
  OnInit,
  OnDestroy,
  HostListener,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { SSEService } from '../core/services/sse.service';
import { SessionService } from '../core/services/session.service';
import { ChatPanelComponent } from '../features/chat/chat-panel.component';
import { AgentMonitorPanelComponent } from '../features/agent-monitor/agent-monitor-panel.component';
import { ActivityLogPanelComponent } from '../features/activity-log/activity-log-panel.component';
import { PermissionDialogComponent } from '../features/permission-dialog/permission-dialog.component';
import { SessionTabsComponent } from '../features/session-tabs/session-tabs.component';
import { FileTreePanelComponent } from '../features/file-tree/file-tree-panel.component';
import { TokenUsageBarComponent } from '../features/token-usage/token-usage-bar.component';
import { SessionBrowserComponent } from '../features/session-browser/session-browser.component';
import { NotificationService } from '../core/services/notification.service';
import { ExportService } from '../core/services/export.service';
import { StatusBadgeComponent } from '../shared/components/status-badge.component';
import { CostDisplayComponent } from '../shared/components/cost-display.component';
import { FormsModule } from '@angular/forms';
import { UnifiedSessionInfo } from '../models';

@Component({
  selector: 'app-workspace',
  standalone: true,
  imports: [
    FormsModule,
    ChatPanelComponent,
    AgentMonitorPanelComponent,
    ActivityLogPanelComponent,
    PermissionDialogComponent,
    SessionTabsComponent,
    SessionBrowserComponent,
    FileTreePanelComponent,
    TokenUsageBarComponent,
    StatusBadgeComponent,
    CostDisplayComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- Header -->
    <header class="h-12 border-b border-border bg-card flex items-center justify-between px-4 shrink-0 z-10">
      <!-- Left: Logo and title -->
      <div class="flex items-center gap-3">
        <div class="flex items-center gap-2">
          <div class="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              class="w-4 h-4 text-primary"
            >
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <span class="text-sm font-semibold text-foreground">Claude GUI</span>
        </div>

        <!-- Sessions browser dropdown -->
        <div class="relative ml-2 pl-3 border-l border-border" #sessionBrowserContainer>
          <button
            (click)="showSessionBrowser.set(!showSessionBrowser())"
            class="flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-3.5 h-3.5">
              <path fill-rule="evenodd" d="M2 4.75A.75.75 0 012.75 4h14.5a.75.75 0 010 1.5H2.75A.75.75 0 012 4.75zM2 10a.75.75 0 01.75-.75h14.5a.75.75 0 010 1.5H2.75A.75.75 0 012 10zm0 5.25a.75.75 0 01.75-.75h14.5a.75.75 0 010 1.5H2.75a.75.75 0 01-.75-.75z" clip-rule="evenodd"/>
            </svg>
            Sessions
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-3 h-3">
              <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd"/>
            </svg>
          </button>

          @if (showSessionBrowser()) {
            <div class="fixed inset-0 z-40" (click)="showSessionBrowser.set(false)"></div>
            <app-session-browser
              class="z-50"
              [sessions]="session.allSessions()"
              [activeSessionId]="session.currentSessionId()"
              [isLoading]="session.isLoadingSessions()"
              (sessionSelected)="onBrowserSessionSelected($event)"
            />
          }
        </div>

        <!-- Session info -->
        @if (sse.sessionMeta(); as meta) {
          <div class="hidden sm:flex items-center gap-2 ml-2 pl-3 border-l border-border">
            <span class="text-xs text-muted-foreground font-mono">{{ meta.model }}</span>
            <span class="text-border">|</span>
            <span class="text-xs text-muted-foreground font-mono truncate max-w-[200px]" [title]="meta.cwd">
              {{ shortenPath(meta.cwd) }}
            </span>
          </div>
        }

        <!-- Read-only badge for terminal sessions -->
        @if (session.isReadOnly()) {
          <span class="ml-2 px-2 py-0.5 rounded text-[10px] font-medium bg-yellow-500/15 text-yellow-400 border border-yellow-500/30">
            Terminal - Read Only
          </span>
        }
      </div>

      <!-- Right: Status, cost, controls -->
      <div class="flex items-center gap-3">
        @if (session.currentSessionId()) {
          <app-status-badge [status]="sse.sessionStatus()" />
          <app-cost-display [cost]="sse.totalCost()" />
        }

        @if (sse.tokenUsage()) {
          <app-token-usage-bar [usage]="sse.tokenUsage()" />
        }

        <!-- Toolbar buttons -->
        <div class="flex items-center gap-1">
          <button (click)="showFileTree.set(!showFileTree())" class="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors" title="Toggle file tree">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4"><path d="M3.75 3A1.75 1.75 0 002 4.75v3.26a3.235 3.235 0 011.75-.51h12.5c.644 0 1.245.188 1.75.51V6.75A1.75 1.75 0 0016.25 5h-4.836a.25.25 0 01-.177-.073L9.823 3.513A1.75 1.75 0 008.586 3H3.75zM3.75 9A1.75 1.75 0 002 10.75v4.5c0 .966.784 1.75 1.75 1.75h12.5A1.75 1.75 0 0018 15.25v-4.5A1.75 1.75 0 0016.25 9H3.75z"/></svg>
          </button>
          <button (click)="showSearch.set(!showSearch())" class="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors" title="Search (Ctrl+F)">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4"><path fill-rule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clip-rule="evenodd"/></svg>
          </button>
          <button (click)="exportMarkdown()" class="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors" title="Export as Markdown">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4"><path d="M10.75 2.75a.75.75 0 00-1.5 0v8.614L6.295 8.235a.75.75 0 10-1.09 1.03l4.25 4.5a.75.75 0 001.09 0l4.25-4.5a.75.75 0 00-1.09-1.03l-2.955 3.129V2.75z"/><path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z"/></svg>
          </button>
        </div>

        <!-- Stop button (when running) -->
        @if (sse.sessionStatus() === 'running') {
          <button
            (click)="stopSession()"
            class="px-3 py-1.5 rounded-lg text-xs font-medium bg-destructive/15 text-red-400 hover:bg-destructive/25 border border-destructive/30 transition-colors"
          >
            Stop
          </button>
        }

        <!-- New Session button -->
        <button
          (click)="showNewSession.set(!showNewSession())"
          [disabled]="session.isCreating()"
          class="px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          @if (session.isCreating()) {
            Creating...
          } @else {
            New Session
          }
        </button>
      </div>
    </header>

    <!-- New Session Form (dropdown panel) -->
    @if (showNewSession()) {
      <div class="border-b border-border bg-card/80 backdrop-blur-sm px-4 py-3 shrink-0 z-10">
        <div class="flex items-end gap-3 flex-wrap">
          <div class="flex flex-col gap-1 relative" #cwdContainer>
            <label class="text-[10px] text-muted-foreground uppercase tracking-wider">Working Dir</label>
            <div class="relative">
              <input
                type="text"
                [(ngModel)]="newSessionCwd"
                (focus)="cwdDropdownOpen.set(true)"
                (input)="cwdDropdownOpen.set(true)"
                placeholder="e.g. /home/user/project"
                class="px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground font-mono placeholder-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/50 w-72 pr-7"
              />
              @if (cwdHistory().length > 0) {
                <button
                  type="button"
                  (mousedown)="$event.preventDefault(); cwdDropdownOpen.set(!cwdDropdownOpen())"
                  class="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-3.5 h-3.5">
                    <path fill-rule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clip-rule="evenodd" />
                  </svg>
                </button>
              }
            </div>
            @if (cwdDropdownOpen() && filteredCwdHistory().length > 0) {
              <div class="absolute top-full left-0 mt-1 w-72 max-h-48 overflow-y-auto rounded-lg bg-popover border border-border shadow-lg z-50">
                @for (dir of filteredCwdHistory(); track dir) {
                  <button
                    type="button"
                    (mousedown)="selectCwd(dir)"
                    class="w-full text-left px-2.5 py-1.5 text-xs font-mono text-foreground hover:bg-accent transition-colors flex items-center justify-between gap-2"
                  >
                    <span class="truncate">{{ dir }}</span>
                    <button
                      type="button"
                      (mousedown)="$event.stopPropagation(); removeCwdFromHistory(dir)"
                      class="text-muted-foreground/50 hover:text-red-400 shrink-0"
                      title="Remove"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3">
                        <path d="M5.28 4.22a.75.75 0 00-1.06 1.06L6.94 8l-2.72 2.72a.75.75 0 101.06 1.06L8 9.06l2.72 2.72a.75.75 0 101.06-1.06L9.06 8l2.72-2.72a.75.75 0 00-1.06-1.06L8 6.94 5.28 4.22z" />
                      </svg>
                    </button>
                  </button>
                }
              </div>
            }
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-[10px] text-muted-foreground uppercase tracking-wider">Model</label>
            <select
              [(ngModel)]="newSessionModel"
              class="px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground font-mono focus:outline-none focus:ring-1 focus:ring-primary/50 w-64"
            >
              @for (m of availableModels; track m.value) {
                <option [value]="m.value">{{ m.label }}</option>
              }
            </select>
          </div>
          <div class="flex flex-col gap-1">
            <label class="text-[10px] text-muted-foreground uppercase tracking-wider">Permission Mode</label>
            <select
              [(ngModel)]="newSessionPermMode"
              class="px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary/50 w-40"
            >
              <option value="default">Default</option>
              <option value="plan">Plan</option>
              <option value="bypassPermissions">Bypass</option>
            </select>
          </div>
          <div class="flex gap-2">
            <button
              (click)="createSession()"
              [disabled]="session.isCreating()"
              class="px-4 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              Create
            </button>
            <button
              (click)="showNewSession.set(false)"
              class="px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground bg-secondary hover:bg-secondary/80 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Session Tabs -->
    @if (session.sessionTabs().length > 0) {
      <app-session-tabs
        [sessions]="session.sessionTabs()"
        [activeSessionId]="session.currentSessionId()"
        (tabSelected)="onTabSelected($event)"
        (tabClosed)="onTabClosed($event)"
        (newSessionRequested)="showNewSession.set(true)"
      />
    }

    <!-- Main panels area -->
    <div class="flex-1 flex overflow-hidden relative">
      <!-- File Tree Panel -->
      @if (showFileTree()) {
        <div class="w-56 border-r border-border shrink-0 overflow-hidden">
          <app-file-tree-panel [fileChanges]="sse.fileChanges()" />
        </div>
      }
      <!-- Left panel: Chat -->
      <div
        class="overflow-hidden flex flex-col"
        [style.width.%]="leftPanelWidth()"
      >
        <app-chat-panel
          [showSearch]="showSearch()"
          (searchClosed)="showSearch.set(false)"
        />
      </div>

      <!-- Vertical divider (draggable) -->
      <div
        #verticalDivider
        class="w-1 bg-border hover:bg-primary/50 cursor-col-resize transition-colors shrink-0 relative group"
        (mousedown)="startVerticalDrag($event)"
      >
        <div class="absolute inset-y-0 -left-1 -right-1 z-10"></div>
      </div>

      <!-- Right panels -->
      <div class="flex-1 flex flex-col overflow-hidden min-w-0">
        <!-- Top right: Agent Monitor -->
        <div
          class="overflow-hidden flex flex-col"
          [style.height.%]="topRightPanelHeight()"
        >
          <app-agent-monitor-panel />
        </div>

        <!-- Horizontal divider (draggable) -->
        <div
          #horizontalDivider
          class="h-1 bg-border hover:bg-primary/50 cursor-row-resize transition-colors shrink-0 relative group"
          (mousedown)="startHorizontalDrag($event)"
        >
          <div class="absolute inset-x-0 -top-1 -bottom-1 z-10"></div>
        </div>

        <!-- Bottom right: Activity Log -->
        <div class="flex-1 overflow-hidden flex flex-col min-h-0">
          <app-activity-log-panel />
        </div>
      </div>
    </div>

    <!-- Permission dialog overlay -->
    <app-permission-dialog />
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      height: 100vh;
      overflow: hidden;
    }
  `],
})
export class WorkspaceComponent implements OnInit, OnDestroy {
  private static readonly CWD_STORAGE_KEY = 'claude-gui:cwd-history';
  private static readonly MAX_CWD_HISTORY = 15;

  readonly sse = inject(SSEService);
  readonly session = inject(SessionService);
  private route = inject(ActivatedRoute);
  readonly notifications = inject(NotificationService);
  readonly exportService = inject(ExportService);

  readonly showNewSession = signal(false);
  readonly showSearch = signal(false);
  readonly showFileTree = signal(false);
  readonly showSessionBrowser = signal(false);
  readonly leftPanelWidth = signal(55);
  readonly topRightPanelHeight = signal(60);

  readonly availableModels = [
    { value: 'claude-sonnet-4-5-20250929', label: 'Sonnet 4.5' },
    { value: 'claude-opus-4-6', label: 'Opus 4.6' },
    { value: 'claude-haiku-4-5-20251001', label: 'Haiku 4.5' },
  ];

  /** Saved working directories (most recent first). */
  readonly cwdHistory = signal<string[]>([]);
  readonly cwdDropdownOpen = signal(false);

  readonly filteredCwdHistory = computed(() => {
    const query = this.newSessionCwd.trim().toLowerCase();
    const history = this.cwdHistory();
    if (!query) return history;
    return history.filter((d) => d.toLowerCase().includes(query));
  });

  newSessionCwd = '';
  newSessionModel = 'claude-sonnet-4-5-20250929';
  newSessionPermMode: 'default' | 'plan' | 'bypassPermissions' = 'default';

  private isDraggingVertical = false;
  private isDraggingHorizontal = false;
  private boundMouseMove: ((e: MouseEvent) => void) | null = null;
  private boundMouseUp: (() => void) | null = null;
  private boundDocClick: ((e: MouseEvent) => void) | null = null;
  private stateRestored = false;

  @ViewChild('cwdContainer') cwdContainerRef!: ElementRef<HTMLElement>;
  @ViewChild('sessionBrowserContainer') sessionBrowserContainerRef!: ElementRef<HTMLElement>;

  constructor() {
    // Auto-save workspace state when tabs, session, or UI layout changes
    effect(() => {
      // Read reactive dependencies
      const tabs = this.session.sessionTabs();
      const activeId = this.session.currentSessionId();
      const lpw = this.leftPanelWidth();
      const trph = this.topRightPanelHeight();
      const ft = this.showFileTree();

      // Don't save until we've restored
      if (!this.stateRestored) return;

      this.session.saveWorkspaceState({
        leftPanelWidth: lpw,
        topRightPanelHeight: trph,
        showFileTree: ft,
      });
    });
  }

  ngOnInit(): void {
    this.cwdHistory.set(this.loadCwdHistory());

    // Restore workspace state from localStorage
    this.restoreWorkspaceState();

    // Pre-fill from querystring ?cwd=...
    const qsCwd = this.route.snapshot.queryParamMap.get('cwd');
    if (qsCwd) {
      this.newSessionCwd = qsCwd;
    } else if (this.cwdHistory().length > 0) {
      this.newSessionCwd = this.cwdHistory()[0];
    }

    // Start polling for all sessions
    this.session.startAllSessionsPolling();

    // Close dropdowns on outside click
    this.boundDocClick = (e: MouseEvent) => {
      if (this.cwdDropdownOpen() && this.cwdContainerRef) {
        const el = this.cwdContainerRef.nativeElement;
        if (!el.contains(e.target as Node)) {
          this.cwdDropdownOpen.set(false);
        }
      }
      if (this.showSessionBrowser() && this.sessionBrowserContainerRef) {
        const el = this.sessionBrowserContainerRef.nativeElement;
        if (!el.contains(e.target as Node)) {
          this.showSessionBrowser.set(false);
        }
      }
    };
    document.addEventListener('mousedown', this.boundDocClick, true);
  }

  private async restoreWorkspaceState(): Promise<void> {
    try {
      const state = await this.session.restoreWorkspace();
      if (state) {
        this.leftPanelWidth.set(state.leftPanelWidth ?? 55);
        this.topRightPanelHeight.set(state.topRightPanelHeight ?? 60);
        this.showFileTree.set(state.showFileTree ?? false);
      }
    } catch {
      // Ignore restore errors
    } finally {
      this.stateRestored = true;
    }
  }

  selectCwd(dir: string): void {
    this.newSessionCwd = dir;
    this.cwdDropdownOpen.set(false);
  }

  removeCwdFromHistory(dir: string): void {
    const updated = this.cwdHistory().filter((d) => d !== dir);
    this.cwdHistory.set(updated);
    this.saveCwdHistory(updated);
  }

  async createSession(): Promise<void> {
    try {
      const cwd = this.newSessionCwd.trim();
      if (cwd) {
        this.addCwdToHistory(cwd);
      }
      await this.session.createSession({
        cwd: cwd || undefined,
        model: this.newSessionModel || undefined,
        permissionMode: this.newSessionPermMode,
      });
      this.showNewSession.set(false);
    } catch (err) {
      console.error('Failed to create session:', err);
    }
  }

  // ── CWD History (localStorage) ──────────────────────────────────

  private addCwdToHistory(dir: string): void {
    const history = this.cwdHistory().filter((d) => d !== dir);
    history.unshift(dir);
    const trimmed = history.slice(0, WorkspaceComponent.MAX_CWD_HISTORY);
    this.cwdHistory.set(trimmed);
    this.saveCwdHistory(trimmed);
  }

  private loadCwdHistory(): string[] {
    try {
      const raw = localStorage.getItem(WorkspaceComponent.CWD_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x: unknown) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  private saveCwdHistory(history: string[]): void {
    try {
      localStorage.setItem(WorkspaceComponent.CWD_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // localStorage full or unavailable
    }
  }

  async stopSession(): Promise<void> {
    const sid = this.session.currentSessionId();
    if (!sid) return;
    try {
      await this.session.interruptSession(sid);
    } catch (err) {
      console.error('Failed to interrupt session:', err);
    }
  }

  shortenPath(path: string): string {
    if (!path) return '';
    const parts = path.replace(/\\/g, '/').split('/');
    if (parts.length <= 3) return path;
    return '.../' + parts.slice(-2).join('/');
  }

  // ── Vertical divider dragging ───────────────────────────────────

  startVerticalDrag(event: MouseEvent): void {
    event.preventDefault();
    this.isDraggingVertical = true;

    const container = (event.target as HTMLElement).parentElement!;
    const containerRect = container.getBoundingClientRect();

    this.boundMouseMove = (e: MouseEvent) => {
      if (!this.isDraggingVertical) return;
      const relX = e.clientX - containerRect.left;
      const pct = (relX / containerRect.width) * 100;
      this.leftPanelWidth.set(Math.max(25, Math.min(75, pct)));
    };

    this.boundMouseUp = () => {
      this.isDraggingVertical = false;
      document.removeEventListener('mousemove', this.boundMouseMove!);
      document.removeEventListener('mouseup', this.boundMouseUp!);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', this.boundMouseMove);
    document.addEventListener('mouseup', this.boundMouseUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }

  // ── Horizontal divider dragging ─────────────────────────────────

  startHorizontalDrag(event: MouseEvent): void {
    event.preventDefault();
    this.isDraggingHorizontal = true;

    const rightPanelContainer = (event.target as HTMLElement).parentElement!;
    const containerRect = rightPanelContainer.getBoundingClientRect();

    this.boundMouseMove = (e: MouseEvent) => {
      if (!this.isDraggingHorizontal) return;
      const relY = e.clientY - containerRect.top;
      const pct = (relY / containerRect.height) * 100;
      this.topRightPanelHeight.set(Math.max(20, Math.min(80, pct)));
    };

    this.boundMouseUp = () => {
      this.isDraggingHorizontal = false;
      document.removeEventListener('mousemove', this.boundMouseMove!);
      document.removeEventListener('mouseup', this.boundMouseUp!);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', this.boundMouseMove);
    document.addEventListener('mouseup', this.boundMouseUp);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
  }

  @HostListener('window:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey && event.key === 'f') {
      event.preventDefault();
      this.showSearch.set(true);
    } else if (event.key === 'Escape') {
      this.showSearch.set(false);
    } else if (event.ctrlKey && event.key === 'n') {
      event.preventDefault();
      this.showNewSession.set(true);
    } else if (event.ctrlKey && event.key === '.') {
      event.preventDefault();
      this.stopSession();
    }
  }

  async onBrowserSessionSelected(sessionInfo: UnifiedSessionInfo): Promise<void> {
    this.showSessionBrowser.set(false);
    try {
      if (sessionInfo.source === 'gui') {
        // Check if this GUI session is already in tabs
        const tabs = this.session.sessionTabs();
        const existingTab = tabs.find((t) => t.id === sessionInfo.id);
        if (existingTab) {
          await this.session.switchSession(sessionInfo.id);
        } else {
          await this.session.reconnectSession(sessionInfo.id);
          this.session.addSessionTab({
            id: sessionInfo.id,
            status: sessionInfo.status === 'active' ? 'running' : 'completed',
            model: sessionInfo.model,
            cwd: sessionInfo.cwd,
            createdAt: new Date(sessionInfo.created).getTime(),
            totalCostUsd: 0,
            turnCount: sessionInfo.messageCount,
            activeSubagents: 0,
          });
        }
      } else {
        // External/terminal session
        await this.session.loadExternalSession(sessionInfo);
      }
    } catch (err) {
      console.error('Failed to select session:', err);
    }
  }

  async onTabSelected(sessionId: string): Promise<void> {
    try {
      await this.session.switchSession(sessionId);
    } catch (err) {
      console.error('Failed to switch session:', err);
    }
  }

  async onTabClosed(sessionId: string): Promise<void> {
    try {
      // Check if this is an external session (don't destroy on backend)
      const allSessions = this.session.allSessions();
      const isExternal = allSessions.some((s) => s.id === sessionId && s.source === 'terminal');

      if (isExternal) {
        this.session.closeExternalTab(sessionId);
      } else {
        this.session.removeSessionTab(sessionId);
        if (sessionId === this.session.currentSessionId()) {
          const tabs = this.session.sessionTabs();
          if (tabs.length > 0) {
            await this.session.switchSession(tabs[0].id);
          } else {
            this.sse.disconnect();
            this.sse.clearMessages();
            this.session.currentSessionId.set(null);
          }
        }
        await this.session.destroySession(sessionId);
      }
    } catch (err) {
      console.error('Failed to close session:', err);
    }
  }

  exportMarkdown(): void {
    const msgs = this.sse.messages();
    const meta = this.sse.sessionMeta();
    const content = this.exportService.exportAsMarkdown(msgs, meta || undefined);
    this.exportService.downloadFile(content, 'claude-session.md', 'text/markdown');
  }

  ngOnDestroy(): void {
    if (this.boundMouseMove) {
      document.removeEventListener('mousemove', this.boundMouseMove);
    }
    if (this.boundMouseUp) {
      document.removeEventListener('mouseup', this.boundMouseUp);
    }
    if (this.boundDocClick) {
      document.removeEventListener('mousedown', this.boundDocClick, true);
    }
    this.session.stopAllSessionsPolling();
    this.sse.disconnect();
  }
}
