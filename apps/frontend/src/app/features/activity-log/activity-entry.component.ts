import {
  Component,
  input,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { ActivityEntry } from '../../models';
import { timeAgo } from '../../shared/utils/format';

@Component({
  selector: 'app-activity-entry',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="py-1.5 px-3 border-b border-border/50 hover:bg-secondary/50 transition-colors cursor-default group"
      (click)="expanded.set(!expanded())"
    >
      <div class="flex items-start gap-2">
        <!-- Type Icon -->
        <div
          class="w-5 h-5 rounded flex items-center justify-center shrink-0 mt-0.5"
          [ngClass]="iconContainerClass()"
        >
          <!-- Tool icon: wrench shape -->
          @if (entry().type === 'tool') {
            <svg class="w-3 h-3" viewBox="0 0 16 16" fill="currentColor">
              <path d="M12.1 3.9a4 4 0 00-5.2.4L5.5 5.7a1 1 0 000 1.4l3.4 3.4a1 1 0 001.4 0l1.4-1.4a4 4 0 00.4-5.2l-1.8 1.8-1.4-1.4L10.7 2.5zM3 11l-1.5 1.5a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0L6 14l-3-3z"/>
            </svg>
          }
          <!-- Agent icon: simple bot -->
          @if (entry().type === 'agent') {
            <svg class="w-3 h-3" viewBox="0 0 16 16" fill="currentColor">
              <rect x="3" y="5" width="10" height="8" rx="1.5" />
              <circle cx="6.5" cy="9" r="1" />
              <circle cx="9.5" cy="9" r="1" />
              <path d="M8 1v4" stroke="currentColor" stroke-width="1.5" fill="none" />
              <circle cx="8" cy="1" r="0.8" />
            </svg>
          }
          <!-- Permission icon: shield -->
          @if (entry().type === 'permission') {
            <svg class="w-3 h-3" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 1L2 4v4c0 3.3 2.6 6.4 6 7 3.4-.6 6-3.7 6-7V4L8 1zm0 2l4 2.2v3.3c0 2.5-1.9 4.8-4 5.4-2.1-.6-4-2.9-4-5.4V5.2L8 3z"/>
            </svg>
          }
          <!-- System icon: info circle -->
          @if (entry().type === 'system') {
            <svg class="w-3 h-3" viewBox="0 0 16 16" fill="currentColor">
              <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5" />
              <circle cx="8" cy="5" r="0.8" />
              <rect x="7.25" y="7" width="1.5" height="4" rx="0.5" />
            </svg>
          }
          <!-- Error icon: triangle alert -->
          @if (entry().type === 'error') {
            <svg class="w-3 h-3" viewBox="0 0 16 16" fill="currentColor">
              <path d="M7.13 2.5a1 1 0 011.74 0l5.5 9.5A1 1 0 0113.5 13.5h-11a1 1 0 01-.87-1.5l5.5-9.5zM7.25 6.5v3h1.5v-3h-1.5zM8 11.5a.75.75 0 100-1.5.75.75 0 000 1.5z"/>
            </svg>
          }
        </div>

        <!-- Content -->
        <div class="flex-1 min-w-0">
          <div class="flex items-baseline gap-1.5">
            <span class="text-sm font-medium text-foreground truncate">
              {{ entry().title }}
            </span>
          </div>
          @if (!expanded()) {
            <p class="text-xs text-muted-foreground truncate mt-0.5">
              {{ entry().detail }}
            </p>
          }
          @if (expanded()) {
            <p class="text-xs text-muted-foreground mt-1 whitespace-pre-wrap break-words leading-relaxed">
              {{ entry().detail }}
            </p>
          }
        </div>

        <!-- Timestamp -->
        <span class="text-xs text-muted-foreground shrink-0 mt-0.5">
          {{ formattedTime() }}
        </span>
      </div>
    </div>
  `,
})
export class ActivityEntryComponent {
  entry = input.required<ActivityEntry>();

  expanded = signal(false);

  iconContainerClass = computed(() => {
    switch (this.entry().type) {
      case 'tool':
        return 'bg-blue-500/15 text-blue-400';
      case 'agent':
        return 'bg-orange-500/15 text-orange-400';
      case 'permission':
        return 'bg-yellow-500/15 text-yellow-400';
      case 'system':
        return 'bg-gray-500/15 text-gray-400';
      case 'error':
        return 'bg-red-500/15 text-red-400';
      default:
        return 'bg-muted text-muted-foreground';
    }
  });

  formattedTime = computed(() => timeAgo(this.entry().timestamp));
}
