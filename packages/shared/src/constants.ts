/** API path constants */
export const API = {
  SESSIONS: '/api/sessions',
  SESSION: (id: string) => `/api/sessions/${id}`,
  SESSION_INTERRUPT: (id: string) => `/api/sessions/${id}/interrupt`,
  MESSAGE: '/api/message',
  SSE: (sessionId: string) => `/api/sse/${sessionId}`,
  PERMISSION: '/api/permission',
} as const;

/** SSE event name constants */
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
