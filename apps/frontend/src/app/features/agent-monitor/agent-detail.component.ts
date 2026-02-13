import {
  Component,
  input,
  output,
  computed,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { SubagentInfo } from '../../models';
import { formatCost, formatDuration, timeAgo } from '../../shared/utils/format';

@Component({
  selector: 'app-agent-detail',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="bg-card border border-border rounded-lg overflow-hidden transition-all duration-200"
      [ngClass]="{
        'border-l-2 border-l-primary shadow-[0_0_12px_rgba(var(--primary-rgb),0.2)]': agent().status === 'running',
        'border-l-2 border-l-muted': agent().status === 'complete'
      }"
    >
      <!-- Header -->
      <div class="flex items-center justify-between p-3 border-b border-border">
        <div class="flex items-center gap-2">
          @if (agent().status === 'running') {
            <span class="relative flex h-2 w-2">
              <span
                class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"
              ></span>
              <span class="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
            </span>
          } @else {
            <svg class="w-3 h-3 text-muted-foreground" viewBox="0 0 16 16" fill="currentColor">
              <path
                d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z"
              />
            </svg>
          }
          <span
            class="text-xs px-2 py-0.5 rounded-full font-medium"
            [ngClass]="agentTypeBadgeClass()"
          >
            {{ agent().agentType }}
          </span>
          <span class="text-sm font-medium text-foreground">{{ agent().description }}</span>
        </div>
        <button
          class="text-muted-foreground hover:text-foreground transition-colors p-1 rounded hover:bg-secondary/50"
          (click)="closed.emit()"
          title="Collapse"
        >
          <svg class="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M4 10l4-4 4 4" />
          </svg>
        </button>
      </div>

      <!-- Stats Bar -->
      <div class="flex items-center gap-4 px-3 py-2 bg-secondary/30 text-xs text-muted-foreground">
        <div class="flex items-center gap-1">
          <span class="text-foreground/60">Cost:</span>
          <span class="font-mono">{{ formattedCost() }}</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="text-foreground/60">Duration:</span>
          <span>{{ formattedDuration() }}</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="text-foreground/60">Started:</span>
          <span>{{ formattedTimeAgo() }}</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="text-foreground/60">Status:</span>
          <span [ngClass]="{
            'text-green-400': agent().status === 'running',
            'text-muted-foreground': agent().status === 'complete'
          }">{{ agent().status }}</span>
        </div>
        <div class="flex items-center gap-1">
          <span class="text-foreground/60">ID:</span>
          <span class="font-mono truncate max-w-[120px]">{{ agent().agentId }}</span>
        </div>
      </div>

      <!-- Prompt Section (collapsible) -->
      <div class="border-b border-border/50">
        <button
          class="w-full flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:bg-secondary/30 transition-colors"
          (click)="promptExpanded.set(!promptExpanded())"
        >
          <svg
            class="w-3 h-3 transition-transform duration-150"
            [ngClass]="{ 'rotate-90': promptExpanded() }"
            viewBox="0 0 16 16"
            fill="currentColor"
          >
            <path d="M6 4l4 4-4 4" />
          </svg>
          <span class="font-medium">Prompt</span>
          <span class="text-muted-foreground/60">({{ agent().prompt.length }} chars)</span>
        </button>
        @if (promptExpanded()) {
          <div
            class="px-3 pb-3 max-h-48 overflow-y-auto"
          >
            <div
              class="bg-background/50 rounded p-2 font-mono text-xs text-muted-foreground whitespace-pre-wrap break-words leading-relaxed"
            >
              {{ agent().prompt }}
            </div>
          </div>
        }
      </div>

      <!-- Stream Content / Result -->
      <div class="p-3">
        <div class="flex items-center gap-2 mb-2">
          <span class="text-xs font-medium text-muted-foreground">
            @if (agent().status === 'running') {
              Live Output
            } @else {
              Result
            }
          </span>
          @if (agent().status === 'running') {
            <span class="relative flex h-1.5 w-1.5">
              <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
              <span class="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
            </span>
          }
        </div>
        <div
          class="bg-background/50 rounded p-3 font-mono text-xs text-muted-foreground max-h-64 overflow-y-auto whitespace-pre-wrap break-words leading-relaxed"
        >
          @if (agent().status === 'complete' && agent().result) {
            {{ agent().result }}
          } @else {
            {{ agent().streamContent || 'Waiting for output...' }}
          }
        </div>
      </div>
    </div>
  `,
})
export class AgentDetailComponent {
  agent = input.required<SubagentInfo>();
  closed = output<void>();

  promptExpanded = signal(false);

  agentTypeBadgeClass = computed(() => {
    const agentType = this.agent().agentType.toLowerCase();
    if (agentType.includes('bash') || agentType.includes('shell')) {
      return 'bg-red-500/20 text-red-400';
    }
    if (agentType.includes('explore') || agentType.includes('search') || agentType.includes('read')) {
      return 'bg-blue-500/20 text-blue-400';
    }
    if (agentType.includes('general') || agentType.includes('code') || agentType.includes('write')) {
      return 'bg-emerald-500/20 text-emerald-400';
    }
    return 'bg-muted text-muted-foreground';
  });

  formattedCost = computed(() => formatCost(this.agent().costUsd));
  formattedDuration = computed(() => formatDuration(this.agent().durationMs));
  formattedTimeAgo = computed(() => timeAgo(this.agent().startedAt));
}
