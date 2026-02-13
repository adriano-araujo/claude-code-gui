import {
  Component,
  Input,
  Output,
  EventEmitter,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgClass } from '@angular/common';

export interface SessionTabInfo {
  id: string;
  label: string;
  status: string;
  cwd?: string;
  model?: string;
  createdAt: number;
}

@Component({
  selector: 'app-session-tabs',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-9 flex items-center bg-background border-b border-border overflow-x-auto scrollbar-hide">
      @for (tab of sessions; track tab.id) {
        <div
          class="group relative flex items-center gap-1.5 px-3 h-full text-xs font-medium cursor-pointer shrink-0 border-r border-border/50 transition-colors"
          [ngClass]="tab.id === activeSessionId
            ? 'bg-card border-b-2 border-b-primary text-foreground'
            : 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-card/50'"
          (click)="tabSelected.emit(tab.id)"
        >
          <span
            class="w-1.5 h-1.5 rounded-full shrink-0"
            [ngClass]="getStatusDotClass(tab.status)"
          ></span>
          <span class="truncate max-w-[120px]" [title]="tab.cwd || tab.label">
            {{ getTabLabel(tab) }}
          </span>
          <button
            class="ml-1 w-4 h-4 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-secondary transition-all shrink-0"
            (click)="onClose($event, tab.id)"
            title="Close session"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-2.5 h-2.5">
              <path d="M5.28 4.22a.75.75 0 00-1.06 1.06L6.94 8l-2.72 2.72a.75.75 0 101.06 1.06L8 9.06l2.72 2.72a.75.75 0 101.06-1.06L9.06 8l2.72-2.72a.75.75 0 00-1.06-1.06L8 6.94 5.28 4.22z" />
            </svg>
          </button>
        </div>
      }
      <button
        class="flex items-center justify-center w-8 h-full shrink-0 text-muted-foreground hover:text-foreground hover:bg-card/50 transition-colors"
        (click)="newSessionRequested.emit()"
        title="New session"
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3.5 h-3.5">
          <path d="M8.75 3.75a.75.75 0 00-1.5 0v3.5h-3.5a.75.75 0 000 1.5h3.5v3.5a.75.75 0 001.5 0v-3.5h3.5a.75.75 0 000-1.5h-3.5v-3.5z" />
        </svg>
      </button>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .scrollbar-hide::-webkit-scrollbar { display: none; }
    .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
  `],
})
export class SessionTabsComponent {
  @Input() sessions: SessionTabInfo[] = [];
  @Input() activeSessionId: string | null = null;

  @Output() tabSelected = new EventEmitter<string>();
  @Output() tabClosed = new EventEmitter<string>();
  @Output() newSessionRequested = new EventEmitter<void>();

  onClose(event: MouseEvent, id: string): void {
    event.stopPropagation();
    this.tabClosed.emit(id);
  }

  getTabLabel(tab: SessionTabInfo): string {
    return tab.label;
  }

  getStatusDotClass(status: string): string {
    switch (status) {
      case 'running': return 'bg-green-400 animate-pulse';
      case 'waiting_permission': return 'bg-orange-400 animate-pulse';
      case 'completed': return 'bg-gray-400';
      case 'error': return 'bg-red-400';
      default: return 'bg-gray-400';
    }
  }
}
