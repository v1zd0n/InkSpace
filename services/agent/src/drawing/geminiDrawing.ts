import { randomUUID } from 'node:crypto';

import type { Content, GoogleGenAI } from '@google/genai';

import { AssistantUnavailableError } from '../assistant.js';
import { lineDrawingPrompt } from './drawingPrompt.js';
import { LineReader } from './lineReader.js';
import { type CanvasInfo, type ChatTurn, type DrawEvent, recentTurns } from './streamDrawing.js';

/** The part of the Gemini client a drawing turn uses (tests give a stand-in). */
export interface GeminiStreamingClient {
  models: { generateContentStream: GoogleGenAI['models']['generateContentStream'] };
}

export interface GeminiDrawingOptions {
  client: GeminiStreamingClient;
  /** `gemini-flash-latest` unless `ASSISTANT_MODEL` says otherwise. */
  model: string;
  turns: ChatTurn[];
  canvas: CanvasInfo | null;
  language: 'bg' | 'en';
  signal?: AbortSignal;
}

/** The conversation as Gemini takes it: the last request with the painting. */
export function geminiContents(
  turns: ChatTurn[],
  canvas: CanvasInfo | null,
  language: 'bg' | 'en',
): Content[] {
  const { turns: recent, context } = recentTurns(turns, canvas, language);
  return recent.map((turn, index) => ({
    role: turn.role === 'assistant' ? 'model' : 'user',
    parts: [
      {
        text:
          index === recent.length - 1 && turn.role === 'user'
            ? `${turn.text}\n\n${context}`
            : turn.text,
      },
    ],
  }));
}

/**
 * One turn of the drawing assistant with Gemini: the answer is lines of text
 * (`lineDrawingPrompt`), read while they stream (`LineReader`), so each stroke is given as soon as
 * its line ends. A failing or blocked model is `AssistantUnavailableError`.
 */
export async function* streamGeminiDrawingTurn({
  client,
  model,
  turns,
  canvas,
  language,
  signal,
}: GeminiDrawingOptions): AsyncGenerator<DrawEvent> {
  const contents = geminiContents(turns, canvas, language);
  if (contents.length === 0) return;
  const reader = new LineReader(() => `drawing-${randomUUID()}`);
  try {
    const stream = await client.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction: lineDrawingPrompt,
        maxOutputTokens: 32000,
        abortSignal: signal,
      },
    });
    for await (const chunk of stream) {
      if (chunk.promptFeedback?.blockReason) {
        throw new Error(`The request was blocked (${chunk.promptFeedback.blockReason}).`);
      }
      const parts = chunk.candidates?.[0]?.content?.parts ?? [];
      // Only the answer: what the model thought on the way is not drawn.
      const text = parts.map((part) => (part.thought ? '' : (part.text ?? ''))).join('');
      if (text) yield* reader.push(text);
    }
    yield* reader.end();
  } catch (error) {
    if (error instanceof AssistantUnavailableError) throw error;
    throw new AssistantUnavailableError(error);
  }
}
