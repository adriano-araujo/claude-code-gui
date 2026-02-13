import {
  Component,
  inject,
  signal,
  computed,
  effect,
  viewChild,
  ElementRef,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { SSEService } from '../../core/services/sse.service';
import { ActivityEntry } from '../../models';
import { ActivityEntryComponent } from './activity-entry.component';

type ActivityFilter = 'all' | 'tool' | 'agent' | 'permission' | 'system' | 'error';

@Component({
  selector: 'app-activity-log-panel',
  standalone: true,
  imports: [NgClass, ActivityEntryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col h-full bg-card/50">
      <!-- Header -->
      <div class="text-sm font-semibold text-foreground p-3 border-b border-border flex items-center justify-between shrink-0">
        <div class="flex items-center gap-2">
          <span>Activity Log</span>
          @if (totalCount() > 0) {
            <span class="text-xs text-muted-foreground font-normal tabular-nums">
              ({{ totalCount() }})
            </span>
          }
        </div>

        <!-- Filter Dropdown / Tabs -->
        <div class="flex items-center gap-1">
          @for (filter of filters; track filter.value) {
            <button
              class="text-xs px-1.5 py-0.5 transition-colors rounded-sm"
              [ngClass]="{
                'text-primary font-medium': activeFilter() === filter.value,
                'text-muted-foreground hover:text-foreground': activeFilter() !== filter.value
              }"
              (click)="activeFilter.set(filter.value)"
              [title]="filter.label"
            >
              <!-- Inline icon per filter type -->
              @if (filter.value === 'all') {
                <span>All</span>
              }
              @if (filter.value === 'tool') {
                <div class="flex items-center gap-1">
                  <span class="w-1.5 h-1.5 rounded-full bg-blue-400 inline-block"></span>
                  <span class="hidden sm:inline">Tools</span>
                </div>
              }
              @if (filter.value === 'agent') {
                <div class="flex items-center gap-1">
                  <span class="w-1.5 h-1.5 rounded-full bg-orange-400 inline-block"></span>
                  <span class="hidden sm:inline">Agents</span>
                </div>
              }
              @if (filter.value === 'error') {
                <div class="flex items-center gap-1">
                  <span class="w-1.5 h-1.5 rounded-full bg-red-400 inline-block"></span>
                  <span class="hidden sm:inline">Errors</span>
                </div>
              }
            </button>
          }
        </div>
      </div>

      <!-- Activity List -->
      <div
        #scrollContainer
        class="flex-1 overflow-y-auto"
      >
        @if (filteredEntries().length === 0) {
          <!-- Empty State -->
          <div class="flex flex-col items-center justify-center h-full text-center px-6 py-8">
            <div class="w-8 h-8 rounded-full bg-secondary/50 flex items-center justify-center mb-3">
              <svg class="w-4 h-4 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <path d="M12 8v4l3 3" />
                <circle cx="12" cy="12" r="9" />
              </svg>
            </div>
            <p class="text-sm text-muted-foreground">
              @if (activeFilter() === 'all') {
                No activity yet. Events will appear as Claude works.
              } @else {
                No {{ activeFilter() }} events recorded.
              }
            </p>
          </div>
        } @else {
          @for (entry of filteredEntries(); track entry.id) {
            <app-activity-entry [entry]="entry" />
          }
        }
      </div>
    </div>
  `,
})
export class ActivityLogPanelComponent {
  private readonly sseService = inject(SSEService);

  scrollContainer = viewChild<ElementRef>('scrollContainer');

  readonly filters: { label: string; value: ActivityFilter }[] = [
    { label: 'All', value: 'all' },
    { label: 'Tools', value: 'tool' },
    { label: 'Agents', value: 'agent' },
    { label: 'Errors', value: 'error' },
  ];

  activeFilter = signal<ActivityFilter>('all');

  activityLog = this.sseService.activityLog;

  totalCount = computed(() => this.activityLog().length);

  filteredEntries = computed(() => {
    const filter = this.activeFilter();
    const entries = this.activityLog();

    if (filter === 'all') {
      return entries;
    }
    return entries.filter((e) => e.type === filter);
  });

  constructor() {
    // Auto-scroll to bottom when new entries arrive
    effect(() => {
      const entries = this.filteredEntries();
      if (entries.length === 0) {
        return;
      }
      const containerRef = this.scrollContainer();
      if (containerRef) {
        const el = containerRef.nativeElement as HTMLElement;
        requestAnimationFrame(() => {
          el.scrollTop = el.scrollHeight;
        });
      }
    });
  }
}
