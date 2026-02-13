/** Discriminated union of all SSE events from backend → frontend */

export interface SessionInitEvent {
  event: 'session:init';
  data: {
    sessionId: string;
    model: string;
    tools: string[];
    cwd: string;
    mcpServers: Array<{ name: string; status: string }>;
    permissionMode: string;
  };
}

export interface SessionResultEvent {
  event: 'session:result';
  data: {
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
  };
}

export interface SessionErrorEvent {
  event: 'session:error';
  data: {
    sessionId: string;
    message: string;
  };
}

export interface MessageStreamEvent {
  event: 'message:stream';
  data: {
    sessionId: string;
    textDelta: string;
  };
}

export interface MessageCompleteEvent {
  event: 'message:complete';
  data: {
    sessionId: string;
    content: ContentBlock[];
  };
}

export interface AgentStartEvent {
  event: 'agent:start';
  data: {
    sessionId: string;
    agentId: string;
    toolUseId: string;
    agentType: string;
    description: string;
    prompt: string;
  };
}

export interface AgentStreamEvent {
  event: 'agent:stream';
  data: {
    sessionId: string;
    agentId: string;
    toolUseId: string;
    textDelta: string;
  };
}

export interface AgentCompleteEvent {
  event: 'agent:complete';
  data: {
    sessionId: string;
    agentId: string;
    toolUseId: string;
    result: string;
    costUsd: number;
    durationMs: number;
  };
}

export interface ToolStartEvent {
  event: 'tool:start';
  data: {
    sessionId: string;
    toolUseId: string;
    toolName: string;
    input: Record<string, unknown>;
  };
}

export interface ToolCompleteEvent {
  event: 'tool:complete';
  data: {
    sessionId: string;
    toolUseId: string;
    toolName: string;
    output: string;
  };
}

export interface PermissionRequestEvent {
  event: 'permission:request';
  data: {
    sessionId: string;
    requestId: string;
    toolName: string;
    input: Record<string, unknown>;
    /** When true, this is an AskUserQuestion with choices */
    isQuestion: boolean;
    questions?: Array<{
      question: string;
      options: Array<{ label: string; description: string }>;
    }>;
  };
}

export interface TokenUsageEvent {
  event: 'token:usage';
  data: {
    sessionId: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    cacheReadTokens: number;
    cacheWriteTokens: number;
    contextWindowUsed: number;
    contextWindowMax: number;
  };
}

export type SSEEvent =
  | SessionInitEvent
  | SessionResultEvent
  | SessionErrorEvent
  | MessageStreamEvent
  | MessageCompleteEvent
  | AgentStartEvent
  | AgentStreamEvent
  | AgentCompleteEvent
  | ToolStartEvent
  | ToolCompleteEvent
  | PermissionRequestEvent
  | TokenUsageEvent;

export type SSEEventName = SSEEvent['event'];

/** Content block types used in MessageCompleteEvent */
export interface TextBlock {
  type: 'text';
  text: string;
}

export interface ToolUseBlock {
  type: 'tool_use';
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface ToolResultBlock {
  type: 'tool_result';
  tool_use_id: string;
  content: string;
}

export type ContentBlock = TextBlock | ToolUseBlock | ToolResultBlock;
