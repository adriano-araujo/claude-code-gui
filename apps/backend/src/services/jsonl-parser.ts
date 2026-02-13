/**
 * Parses Claude CLI JSONL session files into chat messages
 * and watches for live updates via fs.watch.
 */

import { readFile, stat } from 'node:fs/promises';
import { watch, type FSWatcher } from 'node:fs';
import type { ChatMessage, ToolCall } from './jsonl-types.js';

/** Parsed message from JSONL */
export interface ParsedSessionHistory {
  messages: ChatMessage[];
  model?: string;
  cwd?: string;
  totalCost?: number;
}

export interface JsonlLine {
  type: string;
  message?: {
    role: string;
    content: string | ContentBlock[];
    model?: string;
  };
  cwd?: string;
  sessionId?: string;
  uuid?: string;
  timestamp?: string;
  data?: Record<string, unknown>;
  // result fields
  result?: string;
  costUsd?: number;
  totalCostUsd?: number;
  durationMs?: number;
  numTurns?: number;
}

interface ContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string | ContentBlock[];
}

export function parseSessionJsonl(content: string): ParsedSessionHistory {
  const lines = content.split('\n').filter((l) => l.trim().length > 0);
  const messages: ChatMessage[] = [];
  let model: string | undefined;
  let cwd: string | undefined;
  let totalCost: number | undefined;
  let idCounter = 0;

  // Map tool_use_id → ToolCall for associating results later
  const pendingToolCalls = new Map<string, ToolCall>();

  const nextId = () => `jsonl-${++idCounter}`;

  for (const line of lines) {
    let parsed: JsonlLine;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }

    if (parsed.cwd && !cwd) {
      cwd = parsed.cwd;
    }

    if (parsed.type === 'user' && parsed.message) {
      const content = parsed.message.content;
      let text = '';
      if (typeof content === 'string') {
        text = content;
      } else if (Array.isArray(content)) {
        for (const block of content) {
          if (block.type === 'text' && block.text) {
            text += block.text;
          } else if (block.type === 'tool_result' && block.tool_use_id) {
            // Associate tool result output with the corresponding tool call
            const tc = pendingToolCalls.get(block.tool_use_id);
            if (tc) {
              tc.output = extractToolResultText(block);
              pendingToolCalls.delete(block.tool_use_id);
            }
          }
        }
      }

      if (text) {
        messages.push({
          id: nextId(),
          role: 'user',
          content: text,
          timestamp: parsed.timestamp ? new Date(parsed.timestamp).getTime() : Date.now(),
          isStreaming: false,
        });
      }
    } else if (parsed.type === 'assistant' && parsed.message) {
      if (parsed.message.model && !model) {
        model = parsed.message.model;
      }

      const content = parsed.message.content;
      if (Array.isArray(content)) {
        let text = '';
        const toolCalls: ToolCall[] = [];

        for (const block of content) {
          if (block.type === 'text' && block.text) {
            text += block.text;
          } else if (block.type === 'tool_use') {
            const tc: ToolCall = {
              id: block.id ?? nextId(),
              name: block.name ?? 'unknown',
              input: block.input ?? {},
              status: 'complete',
            };
            toolCalls.push(tc);
            // Register for result matching
            if (block.id) {
              pendingToolCalls.set(block.id, tc);
            }
          }
        }

        if (text || toolCalls.length > 0) {
          messages.push({
            id: nextId(),
            role: 'assistant',
            content: text,
            timestamp: parsed.timestamp ? new Date(parsed.timestamp).getTime() : Date.now(),
            isStreaming: false,
            toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
          });
        }
      }
    } else if (parsed.type === 'result') {
      totalCost = parsed.costUsd ?? parsed.totalCostUsd;
    }
  }

  return { messages, model, cwd, totalCost };
}

/** Extract text content from a tool_result block */
function extractToolResultText(block: ContentBlock): string {
  if (typeof block.content === 'string') {
    return block.content;
  }
  if (Array.isArray(block.content)) {
    return block.content
      .filter((b) => b.type === 'text' && b.text)
      .map((b) => b.text!)
      .join('\n');
  }
  return '';
}

export async function parseSessionJsonlFile(filePath: string): Promise<ParsedSessionHistory> {
  const content = await readFile(filePath, 'utf-8');
  return parseSessionJsonl(content);
}

/**
 * Watch a JSONL file for new lines appended.
 * Calls the callback with each new line parsed as JSON.
 * Returns an unsubscribe function.
 */
export function watchSessionJsonl(
  filePath: string,
  onNewLines: (lines: JsonlLine[]) => void,
): () => void {
  let lastSize = 0;
  let watcher: FSWatcher | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  // Initialize with current file size
  stat(filePath).then((s) => {
    lastSize = s.size;
  }).catch(() => {
    // File doesn't exist yet
  });

  const readNewContent = async () => {
    try {
      const s = await stat(filePath);
      if (s.size <= lastSize) return;

      const content = await readFile(filePath, 'utf-8');
      const allBytes = Buffer.byteLength(content, 'utf-8');
      if (allBytes <= lastSize) return;

      // Get only new content
      const fullContent = await readFile(filePath, 'utf-8');
      const newContent = Buffer.from(fullContent).subarray(lastSize).toString('utf-8');
      lastSize = allBytes;

      const newLines = newContent
        .split('\n')
        .filter((l) => l.trim().length > 0)
        .map((l) => {
          try {
            return JSON.parse(l) as JsonlLine;
          } catch {
            return null;
          }
        })
        .filter((l): l is JsonlLine => l !== null);

      if (newLines.length > 0) {
        onNewLines(newLines);
      }
    } catch {
      // File may have been deleted or inaccessible
    }
  };

  try {
    watcher = watch(filePath, () => {
      // Debounce rapid file changes
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(readNewContent, 100);
    });
  } catch {
    // File doesn't exist yet, try polling
  }

  return () => {
    if (watcher) {
      watcher.close();
      watcher = null;
    }
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };
}
