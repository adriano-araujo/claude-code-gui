// Schemas
export { CreateSessionSchema, type CreateSession, SessionInfoSchema, type SessionInfo } from './schemas/session.schema.js';
export { SendMessageSchema, type SendMessage, type MessageContentBlock } from './schemas/message.schema.js';
export { PermissionResponseSchema, type PermissionResponse } from './schemas/permission.schema.js';

// SSE Event types
export type {
  SSEEvent,
  SSEEventName,
  SessionInitEvent,
  SessionResultEvent,
  SessionErrorEvent,
  MessageStreamEvent,
  MessageCompleteEvent,
  AgentStartEvent,
  AgentStreamEvent,
  AgentCompleteEvent,
  ToolStartEvent,
  ToolCompleteEvent,
  PermissionRequestEvent,
  TokenUsageEvent,
  ContentBlock,
  TextBlock,
  ToolUseBlock,
  ToolResultBlock,
} from './types/sse-events.js';

// Constants
export { API, SSE_EVENTS } from './constants.js';
