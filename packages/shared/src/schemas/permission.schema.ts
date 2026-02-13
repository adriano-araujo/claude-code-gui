import { z } from 'zod';

export const PermissionResponseSchema = z.object({
  sessionId: z.string(),
  requestId: z.string(),
  behavior: z.enum(['allow', 'deny']),
  message: z.string().optional(),
  updatedInput: z.record(z.unknown()).optional(),
  /** For AskUserQuestion: the selected answer(s) */
  answer: z.string().optional(),
});

export type PermissionResponse = z.infer<typeof PermissionResponseSchema>;
