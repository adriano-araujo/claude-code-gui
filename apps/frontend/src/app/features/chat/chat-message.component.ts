import { Component, Input, Output, EventEmitter } from '@angular/core';
import { NgClass } from '@angular/common';
import { ChatMessage, ToolCall } from '../../models';
import { MarkdownPipe } from '../../shared/pipes/markdown.pipe';

@Component({
  selector: 'app-chat-message',
  standalone: true,
  imports: [MarkdownPipe, NgClass],
  template: `
    <div
      class="flex w-full mb-3"
      [class.justify-end]="msg.role === 'user'"
      [class.justify-start]="msg.role !== 'user'"
    >
      @if (msg.role === 'system') {
        <div class="max-w-[90%] px-3 py-2 rounded-lg bg-secondary/50 border border-border text-xs text-muted-foreground italic text-center w-full">
          {{ msg.content }}
        </div>
      }
      @if (msg.role === 'user') {
        <div class="max-w-[75%] flex flex-col items-end gap-1">
          <div class="px-4 py-2.5 rounded-2xl rounded-br-md bg-primary text-primary-foreground text-sm leading-relaxed">
            {{ msg.content }}
          </div>
          @if ($any(msg).images?.length) {
            <div class="flex flex-wrap gap-1.5 mt-1">
              @for (img of $any(msg).images; track $index) {
                <img [src]="'data:' + img.mediaType + ';base64,' + img.base64" class="w-16 h-16 rounded-lg object-cover border border-border" alt="Attached image" />
              }
            </div>
          }
          <span class="text-[10px] text-muted-foreground/60 px-1">{{ formatTime(msg.timestamp) }}</span>
        </div>
      }
      @if (msg.role === 'assistant') {
        <div class="max-w-[85%] flex flex-col gap-1">
          <div class="flex items-center gap-2 mb-0.5">
            <div class="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3 h-3 text-primary">
                <path d="M12 2L2 7l10 5 10-5-10-5z" /><path d="M2 17l10 5 10-5" /><path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <span class="text-xs text-muted-foreground font-medium">Claude</span>
          </div>
          @if (msg.content || msg.isStreaming || !msg.toolCalls?.length) {
            <div class="px-4 py-3 rounded-2xl rounded-tl-md bg-card border border-border text-sm leading-relaxed">
              @if (msg.content) {
                <div class="markdown-content" [innerHTML]="msg.content | markdown"></div>
              }
              @if (msg.isStreaming) {
                <span class="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-dot"></span>
                  <span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-dot" style="animation-delay: 0.2s"></span>
                  <span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse-dot" style="animation-delay: 0.4s"></span>
                </span>
              }
            </div>
          }
          @if (msg.toolCalls && msg.toolCalls.length > 0) {
            <div class="flex flex-col gap-1 mt-1">
              @for (tc of msg.toolCalls; track tc.id) {
                <button
                  (click)="toolSelected.emit(tc)"
                  class="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-colors text-left"
                  [ngClass]="tc.id === selectedToolId
                    ? 'border-primary/50 bg-primary/5'
                    : 'border-border bg-card hover:bg-secondary/50'"
                >
                  @if (tc.status === 'running') {
                    <span class="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse-dot shrink-0"></span>
                  } @else {
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3 text-green-400 shrink-0">
                      <path fill-rule="evenodd" d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 0 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207Z" />
                    </svg>
                  }
                  <span class="text-[11px] font-mono text-foreground/80 flex-1 truncate">
                    {{ tc.name }}
                    @if (isFileToolCall(tc)) {
                      <span class="text-muted-foreground/50 ml-1">{{ getToolFilePath(tc) }}</span>
                    }
                  </span>
                  <!-- Open indicator -->
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3 text-muted-foreground/40 shrink-0">
                    <path fill-rule="evenodd" d="M2 8a.75.75 0 0 1 .75-.75h8.69L8.22 4.03a.75.75 0 0 1 1.06-1.06l4.5 4.5a.75.75 0 0 1 0 1.06l-4.5 4.5a.75.75 0 0 1-1.06-1.06l3.22-3.22H2.75A.75.75 0 0 1 2 8Z" />
                  </svg>
                </button>
              }
            </div>
          }
          <span class="text-[10px] text-muted-foreground/60 px-1">{{ formatTime(msg.timestamp) }}</span>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
  `],
})
export class ChatMessageComponent {
  @Input({ required: true }) msg!: ChatMessage;
  @Input() selectedToolId: string | null = null;
  @Output() toolSelected = new EventEmitter<ToolCall>();

  formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  isFileToolCall(tc: ToolCall): boolean {
    return !!(tc.input?.['file_path'] || tc.input?.['filePath'] || tc.input?.['command']);
  }

  getToolFilePath(tc: ToolCall): string {
    const fp = (tc.input?.['file_path'] as string) || (tc.input?.['filePath'] as string) || '';
    if (fp) {
      const parts = fp.split(String.fromCharCode(92)).join('/').split('/');
      return parts[parts.length - 1] || fp;
    }
    const cmd = tc.input?.['command'] as string;
    if (cmd) { return cmd.length > 40 ? cmd.substring(0, 40) + '...' : cmd; }
    return '';
  }
}
