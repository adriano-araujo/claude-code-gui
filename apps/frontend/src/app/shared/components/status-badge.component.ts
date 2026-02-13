import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-status-badge',
  standalone: true,
  template: `
    <span
      class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium"
      [class]="badgeClasses"
    >
      <span
        class="w-1.5 h-1.5 rounded-full"
        [class]="dotClasses"
      ></span>
      {{ label }}
    </span>
  `,
  styles: [`
    :host { display: inline-block; }
  `],
})
export class StatusBadgeComponent {
  @Input() status: string = 'idle';

  get label(): string {
    switch (this.status) {
      case 'running': return 'Running';
      case 'idle': return 'Idle';
      case 'completed': return 'Completed';
      case 'error': return 'Error';
      case 'waiting_permission': return 'Waiting';
      default: return this.status;
    }
  }

  get badgeClasses(): string {
    switch (this.status) {
      case 'running':
        return 'bg-green-500/15 text-green-400 border border-green-500/30';
      case 'idle':
        return 'bg-blue-500/15 text-blue-400 border border-blue-500/30';
      case 'completed':
        return 'bg-muted text-muted-foreground border border-border';
      case 'error':
        return 'bg-destructive/15 text-red-400 border border-destructive/30';
      case 'waiting_permission':
        return 'bg-yellow-500/15 text-yellow-400 border border-yellow-500/30';
      default:
        return 'bg-muted text-muted-foreground border border-border';
    }
  }

  get dotClasses(): string {
    switch (this.status) {
      case 'running':
        return 'bg-green-400 animate-pulse-dot';
      case 'idle':
        return 'bg-blue-400';
      case 'completed':
        return 'bg-muted-foreground';
      case 'error':
        return 'bg-red-400';
      case 'waiting_permission':
        return 'bg-yellow-400 animate-pulse-dot';
      default:
        return 'bg-muted-foreground';
    }
  }
}
