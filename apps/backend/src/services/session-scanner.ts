/**
 * Scans ~/.claude/projects/ for ALL session JSONL files
 * and builds a unified list of all sessions (GUI + terminal).
 *
 * Two-tier scanning:
 * 1. sessions-index.json — rich metadata (summary, firstPrompt, messageCount, etc.)
 * 2. Direct JSONL file scan — discovers sessions not in any index
 *
 * Active terminal detection: counts running `claude.exe` processes,
 * then marks the N most-recently-modified non-result sessions as active.
 */

import { readFile, readdir, stat, open } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { join, basename } from 'node:path';
import { homedir, platform } from 'node:os';
import type { SessionManager } from './session-manager.js';

export interface UnifiedSessionInfo {
  id: string;
  source: 'gui' | 'terminal';
  project: string;
  projectPath: string;
  summary: string;
  firstPrompt: string;
  model?: string;
  cwd?: string;
  status: 'active' | 'completed';
  messageCount: number;
  created: string;
  modified: string;
  gitBranch?: string;
  jsonlPath: string;
}

interface SessionsIndexEntry {
  sessionId: string;
  fullPath: string;
  fileMtime: number;
  firstPrompt: string;
  summary: string;
  messageCount: number;
  created: string;
  modified: string;
  gitBranch?: string;
  projectPath: string;
  isSidechain: boolean;
}

interface SessionsIndex {
  version: number;
  entries: SessionsIndexEntry[];
}

interface ActiveCandidate {
  sessionId: string;
  jsonlMtimeMs: number;
}

const CACHE_TTL_MS = 5000;
const TAIL_BYTES = 4096;
/** Bytes to read from the HEAD of a JSONL file to extract first prompt */
const HEAD_BYTES = 8192;

export class SessionScanner {
  private cache: UnifiedSessionInfo[] | null = null;
  private cacheTimestamp = 0;

  constructor(private sessionManager: SessionManager) {}

  async scanAllSessions(): Promise<UnifiedSessionInfo[]> {
    const now = Date.now();
    if (this.cache && now - this.cacheTimestamp < CACHE_TTL_MS) {
      return this.cache;
    }

    const claudeProjectsDir = join(homedir(), '.claude', 'projects');

    // Get GUI session IDs so we can tag them
    const guiSessionIds = new Set<string>();
    for (const s of this.sessionManager.listSessions()) {
      guiSessionIds.add(s.id);
    }

    // Count active terminal claude processes
    const activeTerminalCount = await this.countActiveClaudeProcesses();

    let projectDirs: string[];
    try {
      projectDirs = await readdir(claudeProjectsDir);
    } catch {
      const results: UnifiedSessionInfo[] = [];
      this.cache = this.appendGuiOnlySessions(results, guiSessionIds);
      this.cacheTimestamp = now;
      return this.cache;
    }

    // Track all sessions by ID (index entries take priority over raw JSONL scan)
    const sessionsById = new Map<string, UnifiedSessionInfo>();
    const candidates: ActiveCandidate[] = [];

    for (const projectDir of projectDirs) {
      const projectFullDir = join(claudeProjectsDir, projectDir);
      const projectName = this.projectNameFromDir(projectDir);

      // 1) Try sessions-index.json for rich metadata
      const indexedIds = new Set<string>();
      const indexPath = join(projectFullDir, 'sessions-index.json');
      try {
        const raw = await readFile(indexPath, 'utf-8');
        const index: SessionsIndex = JSON.parse(raw);
        if (index.entries && Array.isArray(index.entries)) {
          for (const entry of index.entries) {
            if (entry.isSidechain) continue;
            indexedIds.add(entry.sessionId);

            const tailInfo = await this.readTailInfo(entry.fullPath);
            if (tailInfo && !tailInfo.hasResult) {
              candidates.push({ sessionId: entry.sessionId, jsonlMtimeMs: tailInfo.mtimeMs });
            }

            sessionsById.set(entry.sessionId, {
              id: entry.sessionId,
              source: guiSessionIds.has(entry.sessionId) ? 'gui' : 'terminal',
              project: projectName,
              projectPath: entry.projectPath,
              summary: entry.summary || '',
              firstPrompt: entry.firstPrompt || '',
              cwd: entry.projectPath,
              status: 'completed',
              messageCount: entry.messageCount,
              created: entry.created,
              modified: entry.modified,
              gitBranch: entry.gitBranch,
              jsonlPath: entry.fullPath,
            });
          }
        }
      } catch {
        // No valid index — will discover sessions via JSONL scan below
      }

      // 2) Scan for JSONL files not in the index
      try {
        const files = await readdir(projectFullDir);
        const jsonlFiles = files.filter((f) => f.endsWith('.jsonl'));

        for (const jsonlFile of jsonlFiles) {
          const sessionId = basename(jsonlFile, '.jsonl');
          if (indexedIds.has(sessionId)) continue; // Already have rich metadata
          if (sessionsById.has(sessionId)) continue; // Already processed

          const jsonlPath = join(projectFullDir, jsonlFile);
          const tailInfo = await this.readTailInfo(jsonlPath);
          if (!tailInfo) continue;

          // Check if this is an interactive terminal session
          // Terminal sessions always start with type: "file-history-snapshot"
          // SDK/programmatic sessions start with "summary" or "user" with userType: "external"
          const isTerminal = await this.isTerminalSession(jsonlPath);

          // Only terminal sessions are candidates for active detection
          if (!tailInfo.hasResult && isTerminal) {
            candidates.push({ sessionId, jsonlMtimeMs: tailInfo.mtimeMs });
          }

          // Only read full head info for terminal sessions (avoid slow reads on 185+ eval files)
          const headInfo = isTerminal ? await this.readHeadInfo(jsonlPath) : null;

          sessionsById.set(sessionId, {
            id: sessionId,
            source: isTerminal ? (guiSessionIds.has(sessionId) ? 'gui' : 'terminal') : 'terminal',
            project: projectName,
            projectPath: headInfo?.cwd || '',
            summary: headInfo?.summary || '',
            firstPrompt: headInfo?.firstPrompt || '',
            cwd: headInfo?.cwd,
            status: 'completed',
            messageCount: headInfo?.messageCount || 0,
            created: new Date(tailInfo.birthtimeMs).toISOString(),
            modified: new Date(tailInfo.mtimeMs).toISOString(),
            jsonlPath,
          });
        }
      } catch {
        // Skip if directory can't be read
      }
    }

    // Determine which sessions are active
    const activeIds = this.pickActiveSessions(candidates, activeTerminalCount, guiSessionIds);
    for (const [id, session] of sessionsById) {
      if (activeIds.has(id)) {
        session.status = 'active';
      }
    }

    const results = Array.from(sessionsById.values());
    this.cache = this.appendGuiOnlySessions(results, guiSessionIds);
    this.cacheTimestamp = now;
    return this.cache;
  }

  invalidateCache(): void {
    this.cache = null;
  }

  /**
   * Read the tail of a JSONL file to check if it ends with type:'result'
   * and get file timestamps.
   */
  private async readTailInfo(
    jsonlPath: string,
  ): Promise<{ hasResult: boolean; mtimeMs: number; birthtimeMs: number } | null> {
    try {
      const s = await stat(jsonlPath);
      if (s.size === 0) return null;

      const readSize = Math.min(s.size, TAIL_BYTES);
      const fh = await open(jsonlPath, 'r');
      try {
        const buf = Buffer.alloc(readSize);
        await fh.read(buf, 0, readSize, s.size - readSize);
        const tail = buf.toString('utf-8');
        const lines = tail.trimEnd().split('\n');
        const lastLine = lines[lines.length - 1];
        if (!lastLine) return null;
        const lastMsg = JSON.parse(lastLine);
        return {
          hasResult: lastMsg.type === 'result',
          mtimeMs: s.mtimeMs,
          birthtimeMs: s.birthtimeMs,
        };
      } finally {
        await fh.close();
      }
    } catch {
      return null;
    }
  }

  /**
   * Quick check: is this a terminal (interactive CLI) session?
   * Terminal sessions always start with type: "file-history-snapshot".
   * Only reads the first ~512 bytes (first line) for speed.
   */
  private async isTerminalSession(jsonlPath: string): Promise<boolean> {
    try {
      const fh = await open(jsonlPath, 'r');
      try {
        const buf = Buffer.alloc(512);
        const { bytesRead } = await fh.read(buf, 0, 512, 0);
        const firstLine = buf.subarray(0, bytesRead).toString('utf-8').split('\n')[0];
        if (!firstLine) return false;
        // Fast string check before full JSON parse
        return firstLine.includes('"file-history-snapshot"');
      } finally {
        await fh.close();
      }
    } catch {
      return false;
    }
  }

  /**
   * Read the head of a JSONL file to extract first prompt, cwd, summary.
   * Only used for terminal sessions not in any sessions-index.json.
   */
  private async readHeadInfo(
    jsonlPath: string,
  ): Promise<{
    firstPrompt: string;
    summary: string;
    cwd?: string;
    messageCount: number;
  } | null> {
    try {
      const s = await stat(jsonlPath);
      if (s.size === 0) return null;

      const readSize = Math.min(s.size, HEAD_BYTES);
      const fh = await open(jsonlPath, 'r');
      try {
        const buf = Buffer.alloc(readSize);
        await fh.read(buf, 0, readSize, 0);
        const head = buf.toString('utf-8');
        const lines = head.split('\n').filter(Boolean);

        let firstPrompt = '';
        let cwd: string | undefined;
        let summary = '';
        let messageCount = 0;

        for (const line of lines) {
          try {
            const msg = JSON.parse(line);
            messageCount++;

            // Extract summary from dedicated summary message
            if (msg.type === 'summary' && msg.summary) {
              summary = msg.summary;
            }

            // Extract cwd from user message
            if (msg.cwd && !cwd) {
              cwd = msg.cwd;
            }

            // Extract first user prompt
            if (msg.type === 'user' && !firstPrompt) {
              if (typeof msg.message?.content === 'string') {
                firstPrompt = msg.message.content;
              } else if (Array.isArray(msg.message?.content)) {
                const textBlock = msg.message.content.find(
                  (b: { type: string }) => b.type === 'text',
                );
                if (textBlock?.text) firstPrompt = textBlock.text;
              } else if (typeof msg.message === 'string') {
                firstPrompt = msg.message;
              }
            }
          } catch {
            // Skip malformed lines (truncated at buffer boundary)
          }
        }

        // If we only read the head, estimate total message count from file size
        if (s.size > HEAD_BYTES) {
          const avgLineSize = HEAD_BYTES / Math.max(lines.length, 1);
          messageCount = Math.round(s.size / avgLineSize);
        }

        return { firstPrompt, summary, cwd, messageCount };
      } finally {
        await fh.close();
      }
    } catch {
      return null;
    }
  }

  /**
   * Pick which sessions are active:
   * - N = number of running claude.exe terminal processes
   * - Sort non-result candidates by JSONL mtime desc
   * - Top N (excluding GUI sessions) are active
   */
  private pickActiveSessions(
    candidates: ActiveCandidate[],
    terminalProcessCount: number,
    guiSessionIds: Set<string>,
  ): Set<string> {
    if (terminalProcessCount === 0) return new Set();

    const terminalCandidates = candidates.filter(
      (c) => !guiSessionIds.has(c.sessionId),
    );

    terminalCandidates.sort((a, b) => b.jsonlMtimeMs - a.jsonlMtimeMs);

    const activeIds = new Set<string>();
    for (let i = 0; i < Math.min(terminalProcessCount, terminalCandidates.length); i++) {
      activeIds.add(terminalCandidates[i].sessionId);
    }

    return activeIds;
  }

  /**
   * Count running `claude.exe` processes that are terminal sessions.
   * Excludes `--chrome-native-host` (browser extension).
   */
  private countActiveClaudeProcesses(): Promise<number> {
    return new Promise((resolve) => {
      if (platform() === 'win32') {
        execFile(
          'powershell.exe',
          [
            '-NoProfile',
            '-Command',
            `Get-CimInstance Win32_Process -Filter "Name='claude.exe'" | Where-Object { $_.CommandLine -notlike '*--chrome-native-host*' } | Measure-Object | Select-Object -ExpandProperty Count`,
          ],
          { timeout: 5000 },
          (err, stdout) => {
            if (err) { resolve(0); return; }
            const count = parseInt(stdout.trim(), 10);
            resolve(isNaN(count) ? 0 : count);
          },
        );
      } else {
        execFile(
          'pgrep',
          ['-f', 'claude'],
          { timeout: 5000 },
          (err, stdout) => {
            if (err) { resolve(0); return; }
            const pids = stdout.trim().split('\n').filter(Boolean);
            resolve(pids.length);
          },
        );
      }
    });
  }

  private projectNameFromDir(dirName: string): string {
    return dirName
      .replace(/^([A-Z])--(.*)/i, (_, drive, rest) => {
        return drive + ':/' + rest.replace(/-/g, '/');
      })
      .replace(/^([A-Z]):\/\//i, '$1:/');
  }

  private appendGuiOnlySessions(
    existing: UnifiedSessionInfo[],
    guiSessionIds: Set<string>,
  ): UnifiedSessionInfo[] {
    const existingIds = new Set(existing.map((s) => s.id));
    const guiSessions = this.sessionManager.listSessions();

    for (const gs of guiSessions) {
      if (!existingIds.has(gs.id)) {
        existing.push({
          id: gs.id,
          source: 'gui',
          project: gs.cwd ? this.projectNameFromPath(gs.cwd) : 'GUI Session',
          projectPath: gs.cwd || '',
          summary: '',
          firstPrompt: '',
          model: gs.model,
          cwd: gs.cwd,
          status: gs.status === 'completed' || gs.status === 'error' ? 'completed' : 'active',
          messageCount: gs.turnCount,
          created: new Date(gs.createdAt).toISOString(),
          modified: new Date().toISOString(),
          jsonlPath: '',
        });
      }
    }

    return existing;
  }

  private projectNameFromPath(path: string): string {
    const parts = path.replace(/\\/g, '/').split('/');
    return parts[parts.length - 1] || path;
  }
}
