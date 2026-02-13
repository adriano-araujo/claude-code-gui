import {
  Component,
  Input,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgClass } from '@angular/common';

export interface TokenUsageInfo {
  promptTokens: number;
  completionTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  contextWindowUsed: number;
  contextWindowMax: number;
}

@Component({
  selector: 'app-token-usage-bar',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (usage) {
      <div class="flex flex-col gap-0.5 min-w-[140px] cursor-default group relative">
        <div class="h-1.5 rounded-full bg-secondary overflow-hidden">
          <div
            class="h-full rounded-full transition-all duration-500 ease-out"
            [ngClass]="getBarColorClass()"
            [style.width.%]="getPercentage()"
          ></div>
        </div>
        <span class="text-[10px] text-muted-foreground leading-none">
          {{ formatTokenCount(usage.contextWindowUsed) }} / {{ formatTokenCount(usage.contextWindowMax) }}
          ({{ getPercentage().toFixed(0) }}%)
        </span>
        <div class="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 rounded-lg bg-popover border border-border shadow-lg text-xs opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 whitespace-nowrap">
          <div class="space-y-1">
            <div class="flex justify-between gap-4">
              <span class="text-muted-foreground">Prompt:</span>
              <span class="text-foreground font-mono">{{ usage.promptTokens.toLocaleString() }}</span>
            </div>
            <div class="flex justify-between gap-4">
              <span class="text-muted-foreground">Completion:</span>
              <span class="text-foreground font-mono">{{ usage.completionTokens.toLocaleString() }}</span>
            </div>
            <div class="flex justify-between gap-4">
              <span class="text-muted-foreground">Cache Read:</span>
              <span class="text-foreground font-mono">{{ usage.cacheReadTokens.toLocaleString() }}</span>
            </div>
            <div class="flex justify-between gap-4">
              <span class="text-muted-foreground">Cache Write:</span>
              <span class="text-foreground font-mono">{{ usage.cacheWriteTokens.toLocaleString() }}</span>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`:host { display: inline-block; }`],
})
export class TokenUsageBarComponent {
  @Input() usage: TokenUsageInfo | null = null;

  getPercentage(): number {
    if (!this.usage || !this.usage.contextWindowMax) return 0;
    return Math.min(100, (this.usage.contextWindowUsed / this.usage.contextWindowMax) * 100);
  }

  getBarColorClass(): string {
    const p = this.getPercentage();
    if (p >= 90) return 'bg-red-500';
    if (p >= 75) return 'bg-orange-500';
    if (p >= 50) return 'bg-yellow-500';
    return 'bg-green-500';
  }

  formatTokenCount(count: number): string {
    if (count >= 1_000_000) return (count / 1_000_000).toFixed(1) + 'M';
    if (count >= 1_000) return (count / 1_000).toFixed(1) + 'k';
    return count.toString();
  }
}
