/**
 * Internal types used across the backend services.
 * These are not exposed to the frontend.
 */

import type { SDKUserMessage as SDKUserMsg } from '@anthropic-ai/claude-code';
import type { MessageContentBlock } from '@claude-gui/shared';

/** Re-export the SDK's user message type */
export type SDKUserMessage = SDKUserMsg;

/** A message channel that yields SDKUserMessage on demand */
export interface MessageChannel {
  generator: AsyncGenerator<SDKUserMessage, void, unknown>;
  send: (text: string, sessionId: string, content?: MessageContentBlock[]) => void;
}

/** Pending permission request awaiting frontend response */
export interface PendingPermission {
  requestId: string;
  toolName: string;
  input: Record<string, unknown>;
  resolve: (result: PermissionResult) => void;
}

/** The result returned to the SDK's canUseTool callback */
export interface PermissionResult {
  behavior: 'allow' | 'deny';
  updatedInput?: Record<string, unknown>;
  message?: string;
}

/** A subagent (Task tool) tracked during execution */
export interface TrackedSubagent {
  agentId: string;
  toolUseId: string;
  parentToolUseId: string | null;
  description: string;
  prompt: string;
  startedAt: number;
}

/** Status for a session */
export type SessionStatus = 'idle' | 'running' | 'waiting_permission' | 'completed' | 'error';

/** In-memory session state */
export interface Session {
  id: string;
  status: SessionStatus;
  abortController: AbortController;
  sdkBridge: unknown; // Avoids circular import; typed at usage site
  messageChannel: MessageChannel;
  pendingPermissions: Map<string, PendingPermission>;
  activeSubagents: Map<string, TrackedSubagent>;
  model?: string;
  cwd?: string;
  totalCostUsd: number;
  turnCount: number;
  createdAt: number;
}
