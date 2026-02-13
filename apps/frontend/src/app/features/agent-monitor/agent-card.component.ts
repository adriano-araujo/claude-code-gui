import {
  Component,
  input,
  output,
  computed,
  ChangeDetectionStrategy,
  ElementRef,
  viewChild,
  effect,
} from '@angular/core';
import { NgClass } from '@angular/common';
import { SubagentInfo } from '../../models';
import { formatCost, formatDuration, timeAgo } from '../../shared/utils/format';

@Component({
  selector: 'app-agent-card',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="bg-card border border-border rounded-lg p-3 transition-all duration-200"
      [ngClass]="{
        'border-l-2 border-l-primary shadow-[0_0_8px_rgba(var(--primary-rgb),0.15)]': agent().status === 'running',
        'border-l-2 border-l-muted': agent().status === 'complete'
      }"
    >
      <!-- Header Row -->
      <div class="flex items-center gap-2 mb-1.5">
        <!-- Status Indicator -->
        @if (agent().status === 'running') {
          <span class="relative flex h-2 w-2">
            <span
              class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"
            ></span>
            <span class="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
          </span>
        } @else {
          <span class="flex items-center justify-center w-2 h-2">
            <svg class="w-2 h-2 text-muted-foreground" viewBox="0 0 16 16" fill="currentColor">
              <path
                d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z"
              />
            </svg>
          </span>
        }

        <!-- Agent Type Badge -->
        <span
          class="text-xs px-2 py-0.5 rounded-full font-medium"
          [ngClass]="agentTypeBadgeClass()"
        >
          {{ agent().agentType }}
        </span>

        <!-- Description -->
        <span class="text-sm text-foreground truncate flex-1">
          {{ agent().description }}
        </span>

        <!-- Expand Button -->
        <button
          class="text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded hover:bg-secondary/50"
          (click)="expandToggled.emit()"
          title="Expand details"
        >
          <svg class="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M4 6l4 4 4-4" />
          </svg>
        </button>
      </div>

      <!-- Stream Preview (only when running) -->
      @if (agent().status === 'running' && agent().streamContent) {
        <div
          #streamPreview
          class="bg-background/50 rounded p-2 font-mono text-xs text-muted-foreground max-h-32 overflow-y-auto mt-2 whitespace-pre-wrap break-words leading-relaxed"
        >
          {{ streamPreviewText() }}
        </div>
      }

      <!-- Footer -->
      <div class="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
        <span class="font-mono">{{ formattedCost() }}</span>
        <span class="text-border">|</span>
        <span>{{ formattedDuration() }}</span>
        <span class="text-border">|</span>
        <span>{{ formattedTimeAgo() }}</span>
      </div>
    </div>
  `,
})
export class AgentCardComponent {
  agent = input.required<SubagentInfo>();
  expandToggled = output<void>();

  streamPreviewRef = viewChild<ElementRef>('streamPreview');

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

  streamPreviewText = computed(() => {
    const content = this.agent().streamContent;
    if (content.length > 500) {
      return content.slice(-500);
    }
    return content;
  });

  formattedCost = computed(() => formatCost(this.agent().costUsd));
  formattedDuration = computed(() => formatDuration(this.agent().durationMs));
  formattedTimeAgo = computed(() => timeAgo(this.agent().startedAt));

  constructor() {
    effect(() => {
      // Re-read streamContent to track changes
      this.agent().streamContent;
      const previewEl = this.streamPreviewRef();
      if (previewEl) {
        const el = previewEl.nativeElement as HTMLElement;
        // Auto-scroll to bottom when content changes
        requestAnimationFrame(() => {
          el.scrollTop = el.scrollHeight;
        });
      }
    });
  }
}
