import { z } from 'zod';

const TextContentBlockSchema = z.object({
  type: z.literal('text'),
  text: z.string().min(1),
});

const ImageContentBlockSchema = z.object({
  type: z.literal('image'),
  source: z.object({
    type: z.literal('base64'),
    media_type: z.string(),
    data: z.string(),
  }),
});

const ContentBlockSchema = z.discriminatedUnion('type', [
  TextContentBlockSchema,
  ImageContentBlockSchema,
]);

export const SendMessageSchema = z.object({
  sessionId: z.string(),
  text: z.string().min(1).optional(),
  content: z.array(ContentBlockSchema).min(1).optional(),
}).refine(
  (data) => data.text !== undefined || data.content !== undefined,
  { message: 'Either text or content must be provided' },
);

export type SendMessage = z.infer<typeof SendMessageSchema>;

export type MessageContentBlock = z.infer<typeof ContentBlockSchema>;
