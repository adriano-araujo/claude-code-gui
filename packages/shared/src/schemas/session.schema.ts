import { z } from 'zod';

export const CreateSessionSchema = z.object({
  cwd: z.string().optional(),
  model: z.string().optional(),
  systemPrompt: z.string().optional(),
  permissionMode: z.enum(['default', 'plan', 'bypassPermissions']).optional(),
  maxTurns: z.number().positive().optional(),
  maxBudgetUsd: z.number().positive().optional(),
  allowedTools: z.array(z.string()).optional(),
});

export type CreateSession = z.infer<typeof CreateSessionSchema>;

export const SessionInfoSchema = z.object({
  id: z.string(),
  status: z.enum(['idle', 'running', 'waiting_permission', 'completed', 'error']),
  model: z.string().optional(),
  cwd: z.string().optional(),
  createdAt: z.number(),
  totalCostUsd: z.number(),
  turnCount: z.number(),
  activeSubagents: z.number(),
});

export type SessionInfo = z.infer<typeof SessionInfoSchema>;
