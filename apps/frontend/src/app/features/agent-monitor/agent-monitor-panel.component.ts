import {
  Component,
  inject,
  signal,
  computed,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { SSEService } from '../../core/services/sse.service';
import { AgentCardComponent } from './agent-card.component';
import { AgentDetailComponent } from './agent-detail.component';

type FilterTab = 'all' | 'running' | 'completed';

@Component({
  selector: 'app-agent-monitor-panel',
  standalone: true,
  imports: [NgClass, AgentCardComponent, AgentDetailComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col h-full bg-card/50">
      <!-- Header -->
      <div class="text-sm font-semibold text-foreground p-3 border-b border-border flex items-center justify-between shrink-0">
        <div class="flex items-center gap-2">
          <span>Agent Monitor</span>
          @if (runningCount() > 0) {
            <span
              class="bg-primary/20 text-primary text-xs px-2 py-0.5 rounded-full font-medium tabular-nums"
            >
              {{ runningCount() }} active
            </span>
          }
        </div>

        <!-- Filter Tabs -->
        <div class="flex items-center gap-1">
          @for (tab of tabs; track tab.value) {
            <button
              class="text-xs px-2 py-1 transition-colors rounded-sm"
              [ngClass]="{
                'text-primary border-b-2 border-primary font-medium': activeTab() === tab.value,
                'text-muted-foreground hover:text-foreground': activeTab() !== tab.value
              }"
              (click)="activeTab.set(tab.value)"
            >
              {{ tab.label }}
            </button>
          }
        </div>
      </div>

      <!-- Content -->
      <div class="flex-1 overflow-y-auto p-2 space-y-2">
        @if (filteredSubagents().length === 0) {
          <!-- Empty State -->
          <div class="flex flex-col items-center justify-center h-full text-center px-6 py-12">
            <!-- Simple bot icon -->
            <div class="w-10 h-10 rounded-full bg-secondary/50 flex items-center justify-center mb-3">
              <svg class="w-5 h-5 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <rect x="3" y="8" width="18" height="12" rx="2" />
                <circle cx="9" cy="14" r="1.5" fill="currentColor" stroke="none" />
                <circle cx="15" cy="14" r="1.5" fill="currentColor" stroke="none" />
                <path d="M12 2v6" />
                <circle cx="12" cy="2" r="1" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <p class="text-sm text-muted-foreground">
              @if (activeTab() === 'all') {
                No subagents yet. They'll appear here when Claude spawns parallel tasks.
              } @else if (activeTab() === 'running') {
                No running subagents at the moment.
              } @else {
                No completed subagents yet.
              }
            </p>
          </div>
        } @else {
          @for (agent of filteredSubagents(); track agent.agentId) {
            @if (expandedAgentId() === agent.agentId) {
              <app-agent-detail
                [agent]="agent"
                (closed)="expandedAgentId.set(null)"
              />
            } @else {
              <app-agent-card
                [agent]="agent"
                (expandToggled)="toggleExpand(agent.agentId)"
              />
            }
          }
        }
      </div>
    </div>
  `,
})
export class AgentMonitorPanelComponent {
  private readonly sseService = inject(SSEService);

  readonly tabs: { label: string; value: FilterTab }[] = [
    { label: 'All', value: 'all' },
    { label: 'Running', value: 'running' },
    { label: 'Completed', value: 'completed' },
  ];

  activeTab = signal<FilterTab>('all');
  expandedAgentId = signal<string | null>(null);

  subagents = this.sseService.subagents;

  runningCount = computed(() =>
    this.subagents().filter((a) => a.status === 'running').length
  );

  filteredSubagents = computed(() => {
    const tab = this.activeTab();
    const agents = this.subagents();

    switch (tab) {
      case 'running':
        return agents.filter((a) => a.status === 'running');
      case 'completed':
        return agents.filter((a) => a.status === 'complete');
      case 'all':
      default:
        return agents;
    }
  });

  toggleExpand(agentId: string): void {
    if (this.expandedAgentId() === agentId) {
      this.expandedAgentId.set(null);
    } else {
      this.expandedAgentId.set(agentId);
    }
  }
}
