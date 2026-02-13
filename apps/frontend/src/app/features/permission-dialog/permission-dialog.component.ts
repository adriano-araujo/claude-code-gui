import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { SSEService } from '../../core/services/sse.service';
import { SessionService } from '../../core/services/session.service';

@Component({
  selector: 'app-permission-dialog',
  standalone: true,
  imports: [FormsModule, NgClass],
  template: `
    @if (request(); as req) {
      <!-- Backdrop -->
      <div
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      >
        <!-- Dialog card -->
        <div
          class="bg-card border border-border rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden"
        >
          <!-- Header -->
          <div class="px-5 py-4 border-b border-border bg-secondary/30">
            <div class="flex items-center gap-3">
              <div
                class="w-8 h-8 rounded-lg flex items-center justify-center"
                [ngClass]="req.isQuestion ? 'bg-blue-500/15' : 'bg-yellow-500/15'"
              >
                @if (req.isQuestion) {
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-blue-400">
                    <path fill-rule="evenodd" d="M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM8.94 6.94a.75.75 0 1 1-1.061-1.061 3 3 0 1 1 2.871 5.026v.345a.75.75 0 0 1-1.5 0v-.5c0-.72.57-1.172 1.081-1.287A1.5 1.5 0 1 0 8.94 6.94ZM10 15a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" clip-rule="evenodd" />
                  </svg>
                } @else {
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="w-4 h-4 text-yellow-400">
                    <path fill-rule="evenodd" d="M10 1a4.5 4.5 0 0 0-4.5 4.5V9H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-.5V5.5A4.5 4.5 0 0 0 10 1Zm3 8V5.5a3 3 0 1 0-6 0V9h6Z" clip-rule="evenodd" />
                  </svg>
                }
              </div>
              <div>
                <h3 class="text-sm font-semibold text-foreground">
                  {{ req.isQuestion ? 'Question from Claude' : 'Permission Required' }}
                </h3>
                <p class="text-xs text-muted-foreground font-mono">
                  {{ req.toolName }}
                </p>
              </div>
            </div>
          </div>

          <!-- Body -->
          <div class="px-5 py-4 space-y-4 max-h-[50vh] overflow-y-auto">
            @if (req.isQuestion && req.questions) {
              <!-- Question mode -->
              @for (q of req.questions; track q.question) {
                <div class="space-y-2">
                  <p class="text-sm text-foreground font-medium">{{ q.question }}</p>
                  <div class="space-y-1.5">
                    @for (opt of q.options; track opt.label) {
                      <button
                        (click)="selectOption(opt.label)"
                        class="w-full text-left px-3 py-2 rounded-lg border transition-colors text-sm"
                        [ngClass]="selectedOption === opt.label
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-secondary/30 text-muted-foreground hover:bg-secondary'"
                      >
                        <span class="font-medium">{{ opt.label }}</span>
                        @if (opt.description) {
                          <span class="text-xs text-muted-foreground ml-2">{{ opt.description }}</span>
                        }
                      </button>
                    }
                  </div>
                </div>
              }

              <!-- Custom text input for questions -->
              <div>
                <label class="text-xs text-muted-foreground mb-1 block">Or type a custom response:</label>
                <input
                  type="text"
                  [(ngModel)]="customAnswer"
                  (keydown.enter)="submitAnswer()"
                  placeholder="Type your answer..."
                  class="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground placeholder-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
                />
              </div>
            } @else {
              <!-- Tool permission mode -->
              <div>
                <p class="text-xs text-muted-foreground mb-2">Tool input:</p>
                <pre
                  class="bg-secondary rounded-lg p-3 text-xs font-mono text-foreground/80 overflow-x-auto max-h-40 overflow-y-auto"
                >{{ formatInput(req.input) }}</pre>
              </div>
            }
          </div>

          <!-- Footer with actions -->
          <div class="px-5 py-3 border-t border-border bg-secondary/20 flex items-center justify-end gap-2">
            @if (req.isQuestion) {
              <button
                (click)="deny()"
                class="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground bg-secondary hover:bg-secondary/80 border border-border transition-colors"
              >
                Skip
              </button>
              <button
                (click)="submitAnswer()"
                [disabled]="!selectedOption && !customAnswer.trim()"
                class="px-4 py-2 rounded-lg text-sm font-medium text-primary-foreground bg-primary hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Submit
              </button>
            } @else {
              <button
                (click)="deny()"
                class="px-4 py-2 rounded-lg text-sm font-medium text-destructive-foreground bg-destructive/80 hover:bg-destructive transition-colors"
              >
                Deny
              </button>
              <button
                (click)="allow()"
                class="px-4 py-2 rounded-lg text-sm font-medium text-primary-foreground bg-primary hover:bg-primary/90 transition-colors"
              >
                Allow
              </button>
            }
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: contents; }
  `],
})
export class PermissionDialogComponent {
  private sse = inject(SSEService);
  private sessionService = inject(SessionService);

  readonly request = this.sse.permissionRequest;

  selectedOption = '';
  customAnswer = '';

  selectOption(label: string): void {
    this.selectedOption = label;
    this.customAnswer = '';
  }

  formatInput(input: Record<string, unknown>): string {
    return JSON.stringify(input, null, 2);
  }

  async allow(): Promise<void> {
    const req = this.request();
    const sid = this.sessionService.currentSessionId();
    if (!req || !sid) return;

    await this.sessionService.respondPermission({
      sessionId: sid,
      requestId: req.requestId,
      behavior: 'allow',
    });
    this.resetState();
  }

  async deny(): Promise<void> {
    const req = this.request();
    const sid = this.sessionService.currentSessionId();
    if (!req || !sid) return;

    await this.sessionService.respondPermission({
      sessionId: sid,
      requestId: req.requestId,
      behavior: 'deny',
    });
    this.resetState();
  }

  async submitAnswer(): Promise<void> {
    const req = this.request();
    const sid = this.sessionService.currentSessionId();
    if (!req || !sid) return;

    const answer = this.customAnswer.trim() || this.selectedOption;
    if (!answer) return;

    await this.sessionService.respondPermission({
      sessionId: sid,
      requestId: req.requestId,
      behavior: 'allow',
      answer,
    });
    this.resetState();
  }

  private resetState(): void {
    this.selectedOption = '';
    this.customAnswer = '';
  }
}
