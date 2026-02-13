import { Component, Input } from '@angular/core';
import { formatCost } from '../utils/format';

@Component({
  selector: 'app-cost-display',
  standalone: true,
  template: `
    <span
      class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono bg-secondary text-muted-foreground"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 16 16"
        fill="currentColor"
        class="w-3 h-3 text-primary/70"
      >
        <path
          d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1ZM5.5 8a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0Z"
        />
      </svg>
      {{ formatted }}
    </span>
  `,
  styles: [`
    :host { display: inline-block; }
  `],
})
export class CostDisplayComponent {
  @Input() cost: number = 0;

  get formatted(): string {
    return formatCost(this.cost);
  }
}
