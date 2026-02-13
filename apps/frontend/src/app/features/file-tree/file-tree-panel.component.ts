import {
  Component,
  Input,
  ChangeDetectionStrategy,
  computed,
  signal,
} from '@angular/core';
import { NgClass } from '@angular/common';

export interface FileChangeEntry {
  path: string;
  operation: 'read' | 'edit' | 'create' | 'delete';
  timestamp: number;
  count: number;
}

interface DirectoryGroup {
  directory: string;
  files: FileChangeEntry[];
}

@Component({
  selector: 'app-file-tree-panel',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-col h-full bg-background">
      <div class="flex items-center gap-2 px-3 py-2 border-b border-border bg-card shrink-0">
        <span class="text-xs font-semibold text-foreground">Files</span>
        @if (fileChanges.length > 0) {
          <span class="text-[10px] font-medium text-muted-foreground bg-secondary px-1.5 py-0.5 rounded-full">
            {{ fileChanges.length }}
          </span>
        }
      </div>
      <div class="flex-1 overflow-y-auto">
        @if (fileChanges.length === 0) {
          <div class="flex items-center justify-center h-full px-4 py-8">
            <p class="text-xs text-muted-foreground">No file operations yet</p>
          </div>
        } @else {
          @for (group of groupedFiles(); track group.directory) {
            <button
              class="w-full flex items-center gap-1 px-2 py-1 text-[10px] font-medium text-muted-foreground hover:bg-secondary/50 transition-colors"
              (click)="toggleDirectory(group.directory)">
              <span class="text-[10px]" [ngClass]="isCollapsed(group.directory) ? '' : 'rotate-90'">▶</span>
              <span class="truncate">{{ group.directory || '.' }}</span>
            </button>
            @if (!isCollapsed(group.directory)) {
              @for (file of group.files; track file.path) {
                <div class="flex items-center gap-1.5 pl-6 pr-2 py-1 hover:bg-secondary/30 transition-colors cursor-default">
                  <span [ngClass]="getOperationIconClass(file.operation)" class="text-xs">{{ getOperationIcon(file.operation) }}</span>
                  <span class="text-xs text-foreground truncate flex-1" [title]="file.path">
                    {{ getFileName(file.path) }}
                  </span>
                  @if (file.count > 1) {
                    <span class="text-[10px] font-medium px-1 py-0 rounded"
                      [ngClass]="getCountBadgeClass(file.operation)">
                      {{ file.count }}
                    </span>
                  }
                </div>
              }
            }
          }
        }
      </div>
    </div>
  `,
  styles: [`:host { display: flex; flex-direction: column; height: 100%; }`],
})
export class FileTreePanelComponent {
  @Input() fileChanges: FileChangeEntry[] = [];
  private collapsedDirs = signal(new Set());

  groupedFiles = computed(() => {
    const s = [...this.fileChanges];
    const g = new Map();
    for (const f of s) {
      const d = this.getDirectory(f.path);
      if (!g.has(d)) g.set(d, []);
      g.get(d).push(f);
    }
    const r: DirectoryGroup[] = [];
    for (const [dir, files] of g) {
      r.push({ directory: dir, files });
    }
    return r;
  });

  toggleDirectory(dir: string): void {
    const c = new Set(this.collapsedDirs());
    if (c.has(dir)) c.delete(dir);
    else c.add(dir);
    this.collapsedDirs.set(c);
  }

  isCollapsed(dir: string): boolean {
    return this.collapsedDirs().has(dir);
  }

  getDirectory(filePath: string): string {
    const n = filePath.replace(/\\/g, '/');
    const i = n.lastIndexOf('/');
    return i === -1 ? '.' : n.substring(0, i);
  }

  getFileName(filePath: string): string {
    const n = filePath.replace(/\\/g, '/');
    const i = n.lastIndexOf('/');
    return i === -1 ? n : n.substring(i + 1);
  }

  getOperationIcon(op: string): string {
    switch (op) {
      case 'read': return 'R';
      case 'edit': return 'E';
      case 'create': return '+';
      case 'delete': return 'D';
      default: return '?';
    }
  }

  getOperationIconClass(op: string): string {
    switch (op) {
      case 'read': return 'text-blue-400';
      case 'edit': return 'text-yellow-400';
      case 'create': return 'text-green-400';
      case 'delete': return 'text-red-400';
      default: return 'text-muted-foreground';
    }
  }

  getCountBadgeClass(op: string): string {
    switch (op) {
      case 'read': return 'bg-blue-500/15 text-blue-400';
      case 'edit': return 'bg-yellow-500/15 text-yellow-400';
      case 'create': return 'bg-green-500/15 text-green-400';
      case 'delete': return 'bg-red-500/15 text-red-400';
      default: return 'bg-muted text-muted-foreground';
    }
  }
}
