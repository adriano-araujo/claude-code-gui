import {
  Component,
  Input,
  Output,
  EventEmitter,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { UnifiedSessionInfo } from '../../models';

interface GroupedSessions {
  project: string;
  sessions: UnifiedSessionInfo[];
}

@Component({
  selector: 'app-session-browser',
  standalone: true,
  imports: [FormsModule, NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="absolute top-full left-0 mt-1 w-[420px] max-h-[70vh] bg-background border border-border rounded-xl shadow-2xl z-[60] flex flex-col overflow-hidden">
      <!-- Header: filter tabs + search -->
      <div class="px-3 pt-2 pb-1.5 border-b border-border flex flex-col gap-1.5">
        <div class="flex items-center gap-1">
          <button
            (click)="filterMode.set('active')"
            class="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors"
            [ngClass]="filterMode() === 'active'
              ? 'bg-primary/15 text-primary'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'"
          >
            Active
          </button>
          <button
            (click)="filterMode.set('all')"
            class="px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors"
            [ngClass]="filterMode() === 'all'
              ? 'bg-primary/15 text-primary'
              : 'text-muted-foreground hover:text-foreground hover:bg-secondary'"
          >
            All
          </button>
          <span class="ml-auto text-[10px] text-muted-foreground/60">
            {{ filteredCount() }} sessions
          </span>
        </div>
        <input
          type="text"
          [(ngModel)]="searchQuery"
          placeholder="Search sessions..."
          class="w-full px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground font-mono placeholder-muted-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
      </div>

      <!-- Sessions list -->
      <div class="flex-1 overflow-y-auto">
        @if (isLoading && sessions.length === 0) {
          <div class="px-3 py-6 flex flex-col items-center gap-2">
            <span class="inline-flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-dot"></span>
              <span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-dot" style="animation-delay: 0.2s"></span>
              <span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-dot" style="animation-delay: 0.4s"></span>
            </span>
            <span class="text-xs text-muted-foreground">Loading sessions...</span>
          </div>
        } @else if (filteredGroups().length === 0) {
          <div class="px-3 py-6 text-center text-xs text-muted-foreground">
            @if (filterMode() === 'active') {
              No active sessions
            } @else {
              No sessions found
            }
          </div>
        }

        @for (group of filteredGroups(); track group.project) {
          <div class="border-b border-border/50 last:border-b-0">
            <div class="px-3 py-1.5 text-[10px] text-muted-foreground uppercase tracking-wider font-medium bg-background/50 sticky top-0 z-10">
              {{ shortenProject(group.project) }}
            </div>

            @for (session of group.sessions; track session.id) {
              <button
                class="w-full text-left px-3 py-2 hover:bg-accent transition-colors flex items-start gap-2.5"
                [ngClass]="session.id === activeSessionId ? 'bg-accent/50' : ''"
                (click)="onSelect(session)"
              >
                <!-- Source icon -->
                <div class="mt-0.5 shrink-0">
                  @if (session.source === 'terminal') {
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-3.5 h-3.5 text-muted-foreground">
                      <path fill-rule="evenodd" d="M3.25 3A2.25 2.25 0 001 5.25v9.5A2.25 2.25 0 003.25 17h13.5A2.25 2.25 0 0019 14.75v-9.5A2.25 2.25 0 0016.75 3H3.25zm.943 8.752a.75.75 0 01.055-1.06L6.128 9l-1.88-1.693a.75.75 0 111.004-1.114l2.5 2.25a.75.75 0 010 1.114l-2.5 2.25a.75.75 0 01-1.06-.055zM9.75 10.25a.75.75 0 000 1.5h2.5a.75.75 0 000-1.5h-2.5z" clip-rule="evenodd"/>
                    </svg>
                  } @else {
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="w-3.5 h-3.5 text-primary/70">
                      <path d="M12 2L2 7l10 5 10-5-10-5z" />
                      <path d="M2 17l10 5 10-5" />
                      <path d="M2 12l10 5 10-5" />
                    </svg>
                  }
                </div>

                <!-- Content -->
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-1.5">
                    <!-- Status dot -->
                    <span
                      class="w-1.5 h-1.5 rounded-full shrink-0"
                      [ngClass]="session.status === 'active' ? 'bg-green-400 animate-pulse' : 'bg-gray-500'"
                    ></span>
                    <span class="text-xs text-foreground truncate" [title]="session.summary || session.firstPrompt || ''">
                      {{ session.summary || truncatePrompt(session.firstPrompt) || 'No prompt' }}
                    </span>
                  </div>
                  <div class="flex items-center gap-2 mt-0.5">
                    <span class="text-[10px] text-muted-foreground">
                      {{ formatDate(session.modified) }}
                    </span>
                    @if (session.gitBranch) {
                      <span class="text-[10px] text-muted-foreground/70 font-mono">
                        {{ session.gitBranch }}
                      </span>
                    }
                    <span class="text-[10px] text-muted-foreground/50">
                      {{ session.messageCount }} msgs
                    </span>
                  </div>
                </div>

                <!-- Source badge -->
                @if (session.source === 'terminal') {
                  <span class="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-secondary text-muted-foreground font-medium mt-0.5">
                    CLI
                  </span>
                }
              </button>
            }
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
  `],
})
export class SessionBrowserComponent {
  @Input() sessions: UnifiedSessionInfo[] = [];
  @Input() activeSessionId: string | null = null;
  @Input() isLoading = false;
  @Output() sessionSelected = new EventEmitter<UnifiedSessionInfo>();

  searchQuery = '';
  readonly filterMode = signal<'active' | 'all'>('active');

  readonly filteredGroups = computed(() => {
    const query = this.searchQuery.toLowerCase().trim();
    const mode = this.filterMode();
    let sessions = this.sessions;

    // Filter by active/all
    if (mode === 'active') {
      sessions = sessions.filter((s) => s.status === 'active');
    }

    // Filter by search query
    if (query) {
      sessions = sessions.filter((s) =>
        (s.summary || '').toLowerCase().includes(query) ||
        (s.firstPrompt || '').toLowerCase().includes(query) ||
        (s.project || '').toLowerCase().includes(query) ||
        (s.gitBranch || '').toLowerCase().includes(query)
      );
    }

    // Sort: active first, then by modified date desc
    sessions = [...sessions].sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'active' ? -1 : 1;
      }
      return new Date(b.modified).getTime() - new Date(a.modified).getTime();
    });

    // Group by project
    const grouped = new Map<string, UnifiedSessionInfo[]>();
    for (const s of sessions) {
      const key = s.project || 'Unknown';
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(s);
    }

    const result: GroupedSessions[] = [];
    for (const [project, items] of grouped) {
      result.push({ project, sessions: items });
    }
    return result;
  });

  readonly filteredCount = computed(() => {
    return this.filteredGroups().reduce((sum, g) => sum + g.sessions.length, 0);
  });

  onSelect(session: UnifiedSessionInfo): void {
    this.sessionSelected.emit(session);
  }

  shortenProject(project: string): string {
    const parts = project.replace(/\\/g, '/').split('/');
    if (parts.length <= 2) return project;
    return parts.slice(-2).join('/');
  }

  truncatePrompt(prompt: string): string {
    if (!prompt) return '';
    return prompt.length > 80 ? prompt.slice(0, 80) + '...' : prompt;
  }

  formatDate(dateStr: string): string {
    try {
      const d = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - d.getTime();
      const diffMins = Math.floor(diffMs / 60_000);

      if (diffMins < 1) return 'just now';
      if (diffMins < 60) return `${diffMins}m ago`;

      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h ago`;

      const diffDays = Math.floor(diffHours / 24);
      if (diffDays < 7) return `${diffDays}d ago`;

      return d.toLocaleDateString();
    } catch {
      return dateStr;
    }
  }
}
