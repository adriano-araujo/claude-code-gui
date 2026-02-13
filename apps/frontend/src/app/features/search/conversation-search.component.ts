import {
  Component,
  Input,
  Output,
  EventEmitter,
  ChangeDetectionStrategy,
  signal,
  computed,
  ElementRef,
  ViewChild,
  AfterViewInit,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatMessage } from '../../models';

@Component({
  selector: 'app-conversation-search',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-center gap-2 px-3 py-1.5 bg-card border-b border-border">
      <span class="text-muted-foreground shrink-0 text-xs">Search:</span>
      <input
        #searchInput
        type="text"
        [(ngModel)]="searchQueryValue"
        (ngModelChange)="onSearchChanged($event)"
        (keydown.enter)="goToNextMatch()"
        (keydown.escape)="onEscape()"
        placeholder="Search messages..."
        class="flex-1 bg-transparent text-xs text-foreground placeholder-muted-foreground/50 focus:outline-none min-w-0"
      />
      @if (searchQuery()) {
        <span class="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
          @if (matchingIds().length > 0) {
            {{ currentMatchIndex() + 1 }} of {{ matchingIds().length }}
          } @else {
            No matches
          }
        </span>
      }
      @if (matchingIds().length > 1) {
        <div class="flex items-center gap-0.5 shrink-0">
          <button class="w-5 h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            (click)="goToPreviousMatch()" title="Previous">▲</button>
          <button class="w-5 h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            (click)="goToNextMatch()" title="Next">▼</button>
        </div>
      }
      <button class="w-5 h-5 rounded flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors shrink-0"
        (click)="onClose()" title="Close search">✕</button>
    </div>
  `,
  styles: [`:host { display: block; }`],
})
export class ConversationSearchComponent implements AfterViewInit {
  @Input() messages: ChatMessage[] = [];
  @Output() resultSelected = new EventEmitter<string>();
  @Output() closed = new EventEmitter<void>();

  @ViewChild('searchInput') searchInput!: ElementRef;

  searchQueryValue = '';
  searchQuery = signal('');
  currentMatchIndex = signal(0);

  matchingIds = computed(() => {
    const q = this.searchQuery().toLowerCase().trim();
    if (!q) return [] as string[];
    return this.messages
      .filter((m) => m.content.toLowerCase().includes(q))
      .map((m) => m.id);
  });

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.searchInput?.nativeElement?.focus();
    });
  }

  onSearchChanged(value: string): void {
    this.searchQuery.set(value);
    this.currentMatchIndex.set(0);
    this.emitCurrentMatch();
  }

  goToNextMatch(): void {
    const ids = this.matchingIds();
    if (ids.length === 0) return;
    this.currentMatchIndex.set(
      (this.currentMatchIndex() + 1) % ids.length
    );
    this.emitCurrentMatch();
  }

  goToPreviousMatch(): void {
    const ids = this.matchingIds();
    if (ids.length === 0) return;
    this.currentMatchIndex.set(
      (this.currentMatchIndex() - 1 + ids.length) % ids.length
    );
    this.emitCurrentMatch();
  }

  onEscape(): void { this.onClose(); }

  onClose(): void {
    this.searchQuery.set('');
    this.searchQueryValue = '';
    this.currentMatchIndex.set(0);
    this.closed.emit();
  }

  private emitCurrentMatch(): void {
    const ids = this.matchingIds();
    if (ids.length > 0) {
      this.resultSelected.emit(ids[this.currentMatchIndex()]);
    }
  }
}
