import { Injectable } from '@angular/core';
import { ChatMessage } from '../../models';

@Injectable({ providedIn: 'root' })
export class ExportService {

  exportAsMarkdown(
    messages: ChatMessage[],
    sessionMeta?: { model: string; cwd: string }
  ): string {
    const lines: string[] = [];
    lines.push('# Claude GUI Session');
    lines.push('');
    if (sessionMeta) {
      lines.push('**Model:** ' + sessionMeta.model);
      lines.push('**Working Directory:** ' + sessionMeta.cwd);
    }
    lines.push('**Date:** ' + this.formatDate(Date.now()));
    lines.push('');
    lines.push('---');
    lines.push('');

    for (const msg of messages) {
      if (msg.role === 'user') {
        lines.push('## User');
        lines.push('');
        lines.push(msg.content);
        lines.push('');
      } else if (msg.role === 'assistant') {
        lines.push('## Claude');
        lines.push('');
        lines.push(msg.content);
        lines.push('');
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          for (const tc of msg.toolCalls) {
            lines.push('### Tool: ' + tc.name);
            lines.push('');
            if (tc.input) {
              lines.push('```json');
              lines.push(JSON.stringify(tc.input, null, 2));
              lines.push('```');
              lines.push('');
            }
            if (tc.output) {
              lines.push('**Output:**');
              lines.push('');
              lines.push('```');
              lines.push(this.truncateOutput(tc.output, 500));
              lines.push('```');
              lines.push('');
            }
          }
        }
      } else if (msg.role === 'system') {
        lines.push('> *System: ' + msg.content + '*');
        lines.push('');
      }
      lines.push('---');
      lines.push('');
    }
    return lines.join('\n');
  }

  exportAsJson(
    messages: ChatMessage[],
    sessionMeta?: { model: string; cwd: string }
  ): string {
    const data = {
      exportedAt: new Date().toISOString(),
      session: sessionMeta || null,
      messages: messages.map((msg) => ({
        id: msg.id,
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp,
        toolCalls: msg.toolCalls?.map((tc) => ({
          id: tc.id,
          name: tc.name,
          input: tc.input,
          output: tc.output,
          status: tc.status,
        })) || [],
      })),
    };
    return JSON.stringify(data, null, 2);
  }

  downloadFile(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  async copyToClipboard(text: string): Promise<void> {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
  }

  private formatDate(timestamp: number): string {
    const d = new Date(timestamp);
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return y + '-' + mo + '-' + da + ' ' + h + ':' + mi;
  }

  private truncateOutput(output: string, maxLen: number): string {
    if (output.length <= maxLen) return output;
    return output.substring(0, maxLen) + '\n... (truncated)';
  }
}
