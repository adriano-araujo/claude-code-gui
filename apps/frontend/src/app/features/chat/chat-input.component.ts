import {
  Component, Output, EventEmitter, Input, ViewChild, ElementRef, AfterViewInit, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';

export interface ChatInputMessage {
  text: string;
  images: Array<{ base64: string; mediaType: string }>;
}

@Component({
  selector: 'app-chat-input',
  standalone: true,
  imports: [FormsModule, NgClass],
  template: `
    <div class="flex flex-col p-3 bg-card border-t border-border"
      (dragover)="onDragOver($event)" (dragleave)="onDragLeave($event)" (drop)="onDrop($event)"
      [ngClass]="isDragging() ? 'ring-2 ring-primary/50 ring-inset' : ''">
      @if (pendingImages().length > 0) {
        <div class="flex flex-wrap gap-2 mb-2 px-1">
          @for (img of pendingImages(); track $index) {
            <div class="relative group">
              <img [src]="'data:' + img.mediaType + ';base64,' + img.base64"
                class="w-14 h-14 rounded-lg object-cover border border-border" alt="Pending image" />
              <button (click)="removeImage($index)"
                class="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">x</button>
            </div>
          }
        </div>
      }
      <div class="flex items-end gap-2">
        <div class="flex-1 relative">
          <textarea #textareaEl [(ngModel)]="text" [disabled]="disabled" [placeholder]="placeholderText"
            (keydown)="onKeydown($event)" (input)="autoResize()" (paste)="onPaste($event)" rows="1"
            class="w-full resize-none bg-secondary border border-border rounded-xl px-4 py-2.5 text-sm text-foreground placeholder-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary/50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            style="max-height: 160px; min-height: 40px;"></textarea>
        </div>
        <button (click)="send()" [disabled]="disabled || (!text.trim() && pendingImages().length === 0)"
          class="flex-shrink-0 w-9 h-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors disabled:opacity-30 disabled:cursor-not-allowed" title="Send message">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4">
            <path d="M3.105 2.288a.75.75 0 0 0-.826.95l1.414 4.926A1.5 1.5 0 0 0 5.135 9.25h6.115a.75.75 0 0 1 0 1.5H5.135a1.5 1.5 0 0 0-1.442 1.086l-1.414 4.926a.75.75 0 0 0 .826.95l14.095-5.637a.75.75 0 0 0 0-1.4L3.105 2.288Z" />
          </svg>
        </button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    textarea::-webkit-scrollbar { width: 4px; }
    textarea::-webkit-scrollbar-thumb { border-radius: 2px; }
  `],
})
export class ChatInputComponent implements AfterViewInit {
  @Input() disabled = false;
  @Input() hasSession = false;
  @Input() isWaitingPermission = false;
  @Output() messageSent = new EventEmitter<string | ChatInputMessage>();
  @ViewChild('textareaEl') textareaEl!: ElementRef<HTMLTextAreaElement>;
  text = '';
  pendingImages = signal<Array<{ base64: string; mediaType: string }>>([]);
  isDragging = signal(false);

  get placeholderText(): string {
    if (!this.hasSession) return 'Create a session to start chatting...';
    if (this.isWaitingPermission) return 'Respond to the permission request first...';
    return 'Type a message... (Enter to send, Shift+Enter for newline)';
  }

  ngAfterViewInit(): void { if (this.textareaEl) { this.autoResize(); } }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); this.send(); }
  }

  send(): void {
    const trimmed = this.text.trim();
    const images = this.pendingImages();
    if ((!trimmed && images.length === 0) || this.disabled) return;
    if (images.length > 0) {
      this.messageSent.emit({ text: trimmed, images: [...images] });
    } else {
      this.messageSent.emit(trimmed);
    }
    this.text = '';
    this.pendingImages.set([]);
    setTimeout(() => this.autoResize(), 0);
  }

  autoResize(): void {
    const el = this.textareaEl?.nativeElement;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 160) + 'px';
  }

  onPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        event.preventDefault();
        const file = item.getAsFile();
        if (file) this.readImageFile(file);
      }
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault(); event.stopPropagation(); this.isDragging.set(true);
  }
  onDragLeave(event: DragEvent): void {
    event.preventDefault(); event.stopPropagation(); this.isDragging.set(false);
  }
  onDrop(event: DragEvent): void {
    event.preventDefault(); event.stopPropagation(); this.isDragging.set(false);
    const files = event.dataTransfer?.files;
    if (!files) return;
    for (let i = 0; i < files.length; i++) {
      if (files[i].type.startsWith('image/')) this.readImageFile(files[i]);
    }
  }

  removeImage(index: number): void {
    const current = [...this.pendingImages()];
    current.splice(index, 1);
    this.pendingImages.set(current);
  }

  private readImageFile(file: File): void {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1];
      const mediaType = file.type;
      this.pendingImages.update(prev => [...prev, { base64, mediaType }]);
    };
    reader.readAsDataURL(file);
  }
}
