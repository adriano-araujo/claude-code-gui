import { Component, Input, OnChanges } from '@angular/core';
import { NgClass } from '@angular/common';

interface DiffLine {
  type: 'added' | 'removed' | 'context';
  oldNum?: number;
  newNum?: number;
  content: string;
}

@Component({
  selector: 'app-diff-viewer',
  standalone: true,
  imports: [NgClass],
  template: `
    @if (toolName === 'Edit') {
      <div class="rounded-lg border border-border overflow-hidden">
        <div class="bg-secondary border-b border-border text-xs text-muted-foreground px-3 py-1.5 font-mono flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3"><path d="M2 4a2 2 0 0 1 2-2h4.586A2 2 0 0 1 10 2.586L13.414 6A2 2 0 0 1 14 7.414V12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4Z"/></svg>
          {{ getFilePath() }}
          @if (input['replace_all']) {
            <span class="ml-auto text-yellow-400 text-[10px]">replace all</span>
          }
        </div>
        <div class="overflow-x-auto max-h-80 overflow-y-auto">
          @for (line of diffLines; track $index) {
            <div
              class="flex min-h-[1.25rem] font-mono text-xs leading-5"
              [ngClass]="line.type === 'removed' ? 'diff-line-removed' : (line.type === 'added' ? 'diff-line-added' : '')"
            >
              <span class="w-9 text-right pr-1.5 select-none shrink-0 border-r diff-line-num">
                {{ line.oldNum ?? '' }}
              </span>
              <span class="w-9 text-right pr-1.5 select-none shrink-0 border-r diff-line-num">
                {{ line.newNum ?? '' }}
              </span>
              <span
                class="w-5 text-center select-none shrink-0"
                [ngClass]="line.type === 'removed' ? 'text-red-400' : (line.type === 'added' ? 'text-green-400' : 'diff-line-num')"
              >
                {{ line.type === 'removed' ? '-' : (line.type === 'added' ? '+' : '\u00A0') }}
              </span>
              <span
                class="flex-1 whitespace-pre-wrap break-words pl-1"
                [ngClass]="line.type === 'removed' ? 'text-red-300' : (line.type === 'added' ? 'text-green-300' : 'text-foreground/70')"
              >{{ line.content || '\u00A0' }}</span>
            </div>
          }
        </div>
      </div>
    }
    @if (toolName === 'Write') {
      <div class="rounded-lg border border-border overflow-hidden">
        <div class="bg-secondary border-b border-border text-xs text-muted-foreground px-3 py-1.5 font-mono flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3"><path d="M2 4a2 2 0 0 1 2-2h4.586A2 2 0 0 1 10 2.586L13.414 6A2 2 0 0 1 14 7.414V12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4Z"/></svg>
          {{ getFilePath() }}
          <span class="ml-auto text-green-400 text-[10px]">new file</span>
        </div>
        <div class="diff-line-added">
          <pre class="p-3 text-xs font-mono overflow-x-auto max-h-80 overflow-y-auto whitespace-pre-wrap break-words text-green-300">{{ getWriteContent() }}</pre>
        </div>
      </div>
    }
    @if (toolName === 'Read') {
      <div class="rounded-lg border border-border overflow-hidden">
        <div class="bg-secondary border-b border-border text-xs text-muted-foreground px-3 py-1.5 font-mono flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3"><path d="M2 4a2 2 0 0 1 2-2h4.586A2 2 0 0 1 10 2.586L13.414 6A2 2 0 0 1 14 7.414V12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4Z"/></svg>
          {{ getFilePath() }}
        </div>
        <pre class="p-3 text-xs font-mono bg-secondary/50 overflow-x-auto max-h-80 overflow-y-auto whitespace-pre-wrap break-words text-foreground/80">{{ output || 'No output' }}</pre>
      </div>
    }
    @if (toolName === 'Bash') {
      <div class="rounded-lg border border-border overflow-hidden">
        <div class="bg-secondary border-b border-border text-xs text-muted-foreground px-3 py-1.5 font-mono flex items-center gap-2">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3 text-green-400"><path d="M3.757 3.757a.75.75 0 0 1 1.06 0l3.5 3.5a.75.75 0 0 1 0 1.06l-3.5 3.5a.75.75 0 0 1-1.06-1.06L6.72 7.78 3.757 4.817a.75.75 0 0 1 0-1.06Z"/><path d="M8.75 11.5a.75.75 0 0 0 0 1.5h3.5a.75.75 0 0 0 0-1.5h-3.5Z"/></svg>
          Terminal
        </div>
        <div class="px-3 py-2 bg-[#0d1117] border-b border-border/50">
          <div class="flex items-start gap-2 text-xs font-mono">
            <span class="text-green-400 select-none shrink-0">$</span>
            <pre class="text-foreground whitespace-pre-wrap break-all">{{ getBashCommand() }}</pre>
          </div>
        </div>
        @if (output) {
          <pre class="px-3 py-2 text-xs font-mono bg-[#0d1117] overflow-x-auto max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-muted-foreground">{{ output }}</pre>
        }
      </div>
    }
    @if (toolName !== 'Edit' && toolName !== 'Write' && toolName !== 'Read' && toolName !== 'Bash') {
      <div class="rounded-lg border border-border overflow-hidden">
        <div class="bg-secondary border-b border-border text-xs text-muted-foreground px-3 py-1.5 font-mono">{{ toolName }}</div>
        @if (input && hasInputKeys()) {
          <div class="border-b border-border/50">
            <div class="px-2 py-1 text-[10px] text-muted-foreground/60 font-semibold">Input</div>
            <pre class="px-3 pb-2 text-xs font-mono overflow-x-auto max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-foreground/80">{{ formatJson(input) }}</pre>
          </div>
        }
        @if (output) {
          <div>
            <div class="px-2 py-1 text-[10px] text-muted-foreground/60 font-semibold">Output</div>
            <pre class="px-3 pb-2 text-xs font-mono overflow-x-auto max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-foreground/80">{{ output }}</pre>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    :host { display: block; }
    .diff-line-removed { background: rgba(239, 68, 68, 0.08); }
    .diff-line-added { background: rgba(34, 197, 94, 0.08); }
    .diff-line-num { color: hsl(0 0% 64% / 0.3); border-color: hsl(0 0% 18% / 0.3); }
  `],
})
export class DiffViewerComponent implements OnChanges {
  @Input({ required: true }) toolName!: string;
  @Input({ required: true }) input!: Record<string, unknown>;
  @Input() output: string | undefined;

  diffLines: DiffLine[] = [];

  ngOnChanges(): void {
    if (this.toolName === 'Edit') {
      this.diffLines = this.computeDiff(
        (this.input?.['old_string'] as string) || '',
        (this.input?.['new_string'] as string) || ''
      );
    }
  }

  getFilePath(): string {
    return (this.input?.['file_path'] as string) || (this.input?.['filePath'] as string) || 'unknown file';
  }
  getWriteContent(): string {
    return (this.input?.['content'] as string) || (this.input?.['file_text'] as string) || '';
  }
  getBashCommand(): string {
    return (this.input?.['command'] as string) || '';
  }
  hasInputKeys(): boolean {
    return this.input ? Object.keys(this.input).length > 0 : false;
  }
  formatJson(obj: Record<string, unknown>): string {
    try { return JSON.stringify(obj, null, 2); } catch { return String(obj); }
  }

  private computeDiff(oldStr: string, newStr: string): DiffLine[] {
    const a = oldStr.split('\n');
    const b = newStr.split('\n');
    const m = a.length;
    const n = b.length;

    // Guard against very large inputs — fall back to simple removed/added
    if (m > 500 || n > 500) {
      return this.fallbackDiff(a, b);
    }

    // Build LCS DP table
    const dp: number[][] = [];
    for (let i = 0; i <= m; i++) {
      dp[i] = new Array(n + 1).fill(0);
    }
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        if (a[i - 1] === b[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
    }

    // Backtrack to build unified diff
    const result: DiffLine[] = [];
    let i = m;
    let j = n;

    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
        result.unshift({ type: 'context', oldNum: i, newNum: j, content: a[i - 1] });
        i--;
        j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        result.unshift({ type: 'added', newNum: j, content: b[j - 1] });
        j--;
      } else {
        result.unshift({ type: 'removed', oldNum: i, content: a[i - 1] });
        i--;
      }
    }

    return result;
  }

  private fallbackDiff(a: string[], b: string[]): DiffLine[] {
    const result: DiffLine[] = [];
    for (let i = 0; i < a.length; i++) {
      result.push({ type: 'removed', oldNum: i + 1, content: a[i] });
    }
    for (let j = 0; j < b.length; j++) {
      result.push({ type: 'added', newNum: j + 1, content: b[j] });
    }
    return result;
  }
}
