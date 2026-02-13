/**
 * Frontend interface definitions mirroring @claude-gui/shared types.
 * Defined locally to avoid importing Zod-based schemas into the browser.
 */

// ── Session ──────────────────────────────────────────────────────────

export interface SessionInfo {
  id: string;
  status: 'idle' | 'running' | 'waiting_permission' | 'completed' | 'error';
  model?: string;
  cwd?: string;
  createdAt: number;
  totalCostUsd: number;
  turnCount: number;
  activeSubagents: number;
}

export interface CreateSessionOptions {
  cwd?: string;
  model?: string;
  systemPrompt?: string;
  permissionMode?: 'default' | 'plan' | 'bypassPermissions';
  maxTurns?: number;
  maxBudgetUsd?: number;
  allowedTools?: string[];
}

export interface SendMessage {
  sessionId: string;
  text: string;
}

export interface PermissionResponse {
  sessionId: string;
  requestId: string;
  behavior: 'allow' | 'deny';
  message?: string;
  updatedInput?: Record<string, unknown>;
  answer?: string;
}

// ── Unified Session (Terminal + GUI) ─────────────────────────────────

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

export interface ExternalSessionHistory {
  sessionId: string;
  messages: ChatMessage[];
  model?: string;
  cwd?: string;
  totalCost?: number;
  source: 'gui' | 'terminal';
  project: string;
  summary: string;
}

// ── Chat ─────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  isStreaming: boolean;
  toolCalls?: ToolCall[];
  images?: Array<{ base64: string; mediaType: string }>;
}

export interface ToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
  output?: string;
  status: 'running' | 'complete';
}

// ── Subagents ────────────────────────────────────────────────────────

export interface SubagentInfo {
  agentId: string;
  toolUseId: string;
  agentType: string;
  description: string;
  prompt: string;
  streamContent: string;
  result?: string;
  costUsd: number;
  durationMs: number;
  status: 'running' | 'complete';
  startedAt: number;
}

// ── Activity ─────────────────────────────────────────────────────────

export interface ActivityEntry {
  id: string;
  type: 'tool' | 'agent' | 'permission' | 'system' | 'error';
  title: string;
  detail: string;
  timestamp: number;
}

// ── Permissions ──────────────────────────────────────────────────────

export interface PermissionRequest {
  requestId: string;
  toolName: string;
  input: Record<string, unknown>;
  isQuestion: boolean;
  questions?: Array<{
    question: string;
    options: Array<{ label: string; description: string }>;
  }>;
}

// ── Token Usage ─────────────────────────────────────────────────────────

export interface TokenUsageInfo {
  promptTokens: number;
  completionTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  contextWindowUsed: number;
  contextWindowMax: number;
}

// ── File Changes ────────────────────────────────────────────────────────

export interface FileChangeEntry {
  path: string;
  operation: 'read' | 'edit' | 'create' | 'delete';
  timestamp: number;
  count: number;
}

// ── Session Tab ─────────────────────────────────────────────────────────

export interface SessionTabInfo {
  id: string;
  label: string;
  status: string;
  cwd?: string;
  model?: string;
  createdAt: number;
}

// ── SSE Event Data ───────────────────────────────────────────────────

export interface SessionInitData {
  sessionId: string;
  model: string;
  tools: string[];
  cwd: string;
  mcpServers: Array<{ name: string; status: string }>;
  permissionMode: string;
}

export interface SessionResultData {
  sessionId: string;
  totalCostUsd: number;
  durationMs: number;
  numTurns: number;
  isError: boolean;
  result?: string;
  errors?: string[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
  };
}

export interface SessionErrorData {
  sessionId: string;
  message: string;
}

export interface MessageStreamData {
  sessionId: string;
  textDelta: string;
}

export interface ContentBlock {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

export interface MessageCompleteData {
  sessionId: string;
  content: ContentBlock[];
}

export interface AgentStartData {
  sessionId: string;
  agentId: string;
  toolUseId: string;
  agentType: string;
  description: string;
  prompt: string;
}

export interface AgentStreamData {
  sessionId: string;
  agentId: string;
  toolUseId: string;
  textDelta: string;
}

export interface AgentCompleteData {
  sessionId: string;
  agentId: string;
  toolUseId: string;
  result: string;
  costUsd: number;
  durationMs: number;
}

export interface ToolStartData {
  sessionId: string;
  toolUseId: string;
  toolName: string;
  input: Record<string, unknown>;
}

export interface ToolCompleteData {
  sessionId: string;
  toolUseId: string;
  toolName: string;
  output: string;
}

export interface PermissionRequestData {
  sessionId: string;
  requestId: string;
  toolName: string;
  input: Record<string, unknown>;
  isQuestion: boolean;
  questions?: Array<{
    question: string;
    options: Array<{ label: string; description: string }>;
  }>;
}

export interface TokenUsageData {
  sessionId: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  contextWindowUsed: number;
  contextWindowMax: number;
}

// ── Session Meta ─────────────────────────────────────────────────────

export interface SessionMeta {
  model: string;
  tools: string[];
  cwd: string;
}

// ── API Path Constants ───────────────────────────────────────────────

export const API = {
  SESSIONS: '/api/sessions',
  SESSION: (id: string) => `/api/sessions/${id}`,
  SESSION_INTERRUPT: (id: string) => `/api/sessions/${id}/interrupt`,
  MESSAGE: '/api/message',
  SSE: (sessionId: string) => `/api/sse/${sessionId}`,
  PERMISSION: '/api/permission',
  ALL_SESSIONS: '/api/all-sessions',
  EXTERNAL_HISTORY: (id: string) => `/api/external-sessions/${id}/history`,
  EXTERNAL_WATCH: (id: string) => `/api/external-sessions/${id}/watch`,
} as const;

export const SSE_EVENTS = {
  SESSION_INIT: 'session:init',
  SESSION_RESULT: 'session:result',
  SESSION_ERROR: 'session:error',
  MESSAGE_STREAM: 'message:stream',
  MESSAGE_COMPLETE: 'message:complete',
  AGENT_START: 'agent:start',
  AGENT_STREAM: 'agent:stream',
  AGENT_COMPLETE: 'agent:complete',
  TOOL_START: 'tool:start',
  TOOL_COMPLETE: 'tool:complete',
  PERMISSION_REQUEST: 'permission:request',
  TOKEN_USAGE: 'token:usage',
} as const;
