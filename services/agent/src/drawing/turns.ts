import { z } from 'zod';

import { strokeSchema } from './drawingTools.js';
import type { CanvasInfo, ChatTurn } from './streamDrawing.js';

/** The request of the studio's chat (`AssistantChatRequest` in docs/api/openapi.yaml). */
export const chatRequestSchema = z.object({
  messages: z
    .array(z.object({ role: z.string(), parts: z.array(z.unknown()) }).loose())
    .min(1)
    .max(200),
  pageId: z.string().optional(),
  pageVersion: z.number().optional(),
  language: z.enum(['bg', 'en']).catch('bg'),
  canvas: z
    .object({
      width: z.number().positive(),
      height: z.number().positive(),
      drawings: z
        .array(
          z.object({
            id: z.string().max(120),
            name: z.string().max(80),
            x: z.number(),
            y: z.number(),
            width: z.number(),
            height: z.number(),
            strokes: z.array(strokeSchema).max(120).optional(),
          }),
        )
        .max(100),
      selected: z.string().max(120).nullable(),
    })
    .optional(),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

/**
 * The studio's messages (AI SDK UI messages) as turns in words: their texts, and what was drawn
 * or proposed said in brackets, so the model knows what it did before.
 */
export function turnsFromMessages(messages: ChatRequest['messages']): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const message of messages) {
    if (message.role !== 'user' && message.role !== 'assistant') continue;
    const words: string[] = [];
    for (const part of message.parts) {
      const value = part as { type?: unknown; text?: unknown; data?: { name?: unknown } };
      if (value.type === 'text' && typeof value.text === 'string') words.push(value.text);
      else if (value.type === 'data-drawing' && typeof value.data?.name === 'string') {
        words.push(`[Drew "${value.data.name}".]`);
      } else if (value.type === 'data-proposal') words.push('[Proposed changes of the page.]');
    }
    const text = words.join(' ').trim();
    if (text) turns.push({ role: message.role, text });
  }
  return turns;
}

/** The painting as the request gives it, or null. */
export function canvasOf(request: ChatRequest): CanvasInfo | null {
  return request.canvas ?? null;
}

/** What the drawing assistant says when it fails midway or is asked about the page. */
export const drawingTexts = {
  bg: {
    failed: 'Рисуването спря по средата. Опитайте отново.',
    noPage: 'За промени по страницата питайте в редактора с блоковете.',
  },
  en: {
    failed: 'The drawing stopped midway. Please try again.',
    noPage: 'For changes of the page, ask in the blocks editor.',
  },
} as const;
