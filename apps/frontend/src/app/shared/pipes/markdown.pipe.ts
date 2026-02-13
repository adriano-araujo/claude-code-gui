import { Pipe, PipeTransform } from '@angular/core';
import { marked } from 'marked';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

@Pipe({
  name: 'markdown',
  standalone: true,
})
export class MarkdownPipe implements PipeTransform {
  constructor(private sanitizer: DomSanitizer) {
    const renderer = {
      code({ text, lang, escaped }: { text: string; lang?: string; escaped?: boolean }): string {
        const langClass = lang ? ` class="language-${lang}"` : '';
        const langLabel = lang ? `<span class="code-lang-label">${lang}</span>` : '';
        const escapedCode = escaped ? text : escapeHtml(text);
        const copyBtn = `<button class="code-copy-btn" onclick="(function(btn){const code=btn.parentElement.querySelector('code').textContent;navigator.clipboard.writeText(code).then(function(){btn.textContent='Copied!';setTimeout(function(){btn.textContent='Copy'},1500)});})(this)">Copy</button>`;
        return `<div class="code-block-wrapper relative group">${langLabel}${copyBtn}<pre><code${langClass}>${escapedCode}</code></pre></div>`;
      },
    };
    marked.use({ renderer, breaks: true, gfm: true });
  }

  transform(value: string | null | undefined): SafeHtml {
    if (!value) {
      return '';
    }
    const raw = marked.parse(value, { async: false }) as string;
    return this.sanitizer.bypassSecurityTrustHtml(raw);
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
