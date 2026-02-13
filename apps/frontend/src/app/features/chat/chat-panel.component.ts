import {
  Component,
  inject,
  Input,
  Output,
  EventEmitter,
  ViewChild,
  ElementRef,
  AfterViewChecked,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { SSEService } from '../../core/services/sse.service';
import { SessionService } from '../../core/services/session.service';
import { ChatMessageComponent } from './chat-message.component';
import { ChatInputComponent, ChatInputMessage } from './chat-input.component';
import { ConversationSearchComponent } from '../search/conversation-search.component';
import { DiffViewerComponent } from './diff-viewer.component';
import { ToolCall } from '../../models';

@Component({
  selector: 'app-chat-panel',
  standalone: true,
  imports: [ChatMessageComponent, ChatInputComponent, ConversationSearchComponent, DiffViewerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col h-full bg-background">
      <!-- Search bar -->
      @if (showSearch) {
        <app-conversation-search
          [messages]="sse.messages()"
          (resultSelected)="scrollToMessage($event)"
          (closed)="searchClosed.emit()"
        />
      }

      <!-- Messages area -->
      <div
        #scrollContainer
        class="flex-1 overflow-y-auto px-4 py-3 min-h-0"
      >
        @if (sse.displayMessages().length === 0) {
          <div class="flex flex-col items-center justify-center h-full text-center px-8">
            <div class="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mb-4">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                class="w-6 h-6 text-primary"
              >
                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                <path d="M2 17l10 5 10-5" />
                <path d="M2 12l10 5 10-5" />
              </svg>
            </div>
            <h3 class="text-sm font-medium text-foreground mb-1">Claude Agent</h3>
            <p class="text-xs text-muted-foreground max-w-xs">
              @if (session.currentSessionId()) {
                Session connected. Send a message to get started.
              } @else {
                Create a new session to begin chatting with Claude.
              }
            </p>
          </div>
        }

        @for (msg of sse.displayMessages(); track msg.id) {
          <app-chat-message
            [msg]="msg"
            [selectedToolId]="selectedTool()?.id ?? null"
            (toolSelected)="onToolSelected($event)"
          />
        }
      </div>

      <!-- Tool detail drawer -->
      @if (selectedTool(); as tool) {
        <div class="border-t border-border bg-card flex flex-col shrink-0 tool-drawer">
          <div class="flex items-center justify-between px-3 py-1.5 border-b border-border bg-secondary/50 shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              @if (tool.status === 'running') {
                <span class="w-1.5 h-1.5 rounded-full bg-yellow-400 animate-pulse-dot shrink-0"></span>
              } @else {
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3 h-3 text-green-400 shrink-0">
                  <path fill-rule="evenodd" d="M12.416 3.376a.75.75 0 0 1 .208 1.04l-5 7.5a.75.75 0 0 1-1.154.114l-3-3a.75.75 0 0 1 1.06-1.06l2.353 2.353 4.493-6.74a.75.75 0 0 1 1.04-.207Z" />
                </svg>
              }
              <span class="text-[11px] font-mono text-foreground font-medium">{{ tool.name }}</span>
              @if (getToolFilePath(tool)) {
                <span class="text-[10px] text-muted-foreground/60 font-mono truncate">{{ getToolFilePath(tool) }}</span>
              }
            </div>
            <button
              (click)="selectedTool.set(null)"
              class="p-1 rounded-md hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors shrink-0"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" class="w-3.5 h-3.5">
                <path d="M5.28 4.22a.75.75 0 00-1.06 1.06L6.94 8l-2.72 2.72a.75.75 0 101.06 1.06L8 9.06l2.72 2.72a.75.75 0 101.06-1.06L9.06 8l2.72-2.72a.75.75 0 00-1.06-1.06L8 6.94 5.28 4.22z" />
              </svg>
            </button>
          </div>
          <div class="flex-1 overflow-y-auto p-2 min-h-0">
            <app-diff-viewer [toolName]="tool.name" [input]="tool.input" [output]="tool.output" />
          </div>
        </div>
      }

      <!-- Read-only banner for terminal sessions -->
      @if (session.isReadOnly()) {
        <div class="px-4 py-2 bg-yellow-500/10 border-t border-yellow-500/20 text-center">
          <span class="text-xs text-yellow-400">Terminal session - Read only</span>
        </div>
      }

      <!-- Input area -->
      <app-chat-input
        [disabled]="!session.currentSessionId() || sse.permissionRequest() !== null || session.isReadOnly()"
        [hasSession]="!!session.currentSessionId()"
        [isWaitingPermission]="sse.permissionRequest() !== null"
        (messageSent)="onSend($event)"
      />
    </div>
  `,
  styles: [`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .tool-drawer {
      max-height: 45%;
      min-height: 100px;
    }
  `],
})
export class ChatPanelComponent implements AfterViewChecked {
  readonly sse = inject(SSEService);
  readonly session = inject(SessionService);

  @Input() showSearch = false;
  @Output() searchClosed = new EventEmitter<void>();

  @ViewChild('scrollContainer') scrollContainer!: ElementRef<HTMLDivElement>;

  readonly selectedTool = signal<ToolCall | null>(null);

  private previousMessageCount = 0;
  private shouldAutoScroll = true;

  ngAfterViewChecked(): void {
    const currentCount = this.sse.displayMessages().length;
    const streamingText = this.sse.streamingText();

    // Auto-scroll when new messages arrive or streaming text updates
    if (currentCount !== this.previousMessageCount || streamingText.length > 0) {
      this.previousMessageCount = currentCount;
      if (this.shouldAutoScroll) {
        this.scrollToBottom();
      }
    }
  }

  onToolSelected(tool: ToolCall): void {
    // Toggle if clicking the same tool
    if (this.selectedTool()?.id === tool.id) {
      this.selectedTool.set(null);
    } else {
      this.selectedTool.set(tool);
    }
  }

  getToolFilePath(tc: ToolCall): string {
    const fp = (tc.input?.['file_path'] as string) || (tc.input?.['filePath'] as string) || '';
    if (fp) {
      const parts = fp.replace(/\\/g, '/').split('/');
      return parts[parts.length - 1] || fp;
    }
    const cmd = tc.input?.['command'] as string;
    if (cmd) return cmd.length > 50 ? cmd.substring(0, 50) + '...' : cmd;
    return '';
  }

  async onSend(event: string | ChatInputMessage): Promise<void> {
    const sid = this.session.currentSessionId();
    if (!sid) return;
    this.shouldAutoScroll = true;
    this.selectedTool.set(null);
    const text = typeof event === 'string' ? event : event.text;
    const images = typeof event !== 'string' ? event.images : undefined;
    try {
      await this.session.sendMessage(sid, text, images);
    } catch (err) {
      console.error('Failed to send message:', err);
    }
  }

  scrollToMessage(messageId: string): void {
    const el = this.scrollContainer?.nativeElement;
    if (!el) return;
    const msgEl = el.querySelector('[data-message-id="' + messageId + '"]');
    if (msgEl) {
      msgEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  private scrollToBottom(): void {
    const el = this.scrollContainer?.nativeElement;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }
}
