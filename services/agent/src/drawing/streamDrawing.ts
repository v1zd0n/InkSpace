import { randomUUID } from 'node:crypto';

import type Anthropic from '@anthropic-ai/sdk';

import { AssistantUnavailableError } from '../assistant.js';
import { drawingSystemPrompt } from './drawingPrompt.js';
import {
  type ChangeDrawingInput,
  changeDrawingInput,
  changePageInput,
  type DrawingHead,
  drawingTools,
  drawPictureInput,
  type StrokeData,
} from './drawingTools.js';
import { StrokeScanner } from './strokeScanner.js';

/** What the painting is like now, as the studio sends it with the request. */
export interface CanvasInfo {
  width: number;
  height: number;
  drawings: {
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
    /** Its strokes, so it can be drawn again changed (the studio sends those of recent ones). */
    strokes?: StrokeData[];
  }[];
  selected: string | null;
}

/** One message of the conversation, in words (what was drawn is said in words too). */
export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

/** What a drawing turn gives, in the order it happens. */
export type DrawEvent =
  | { type: 'text'; text: string }
  | { type: 'drawing-start'; id: string; head: DrawingHead }
  | { type: 'stroke'; drawingId: string; index: number; stroke: StrokeData }
  | { type: 'drawing'; id: string; head: DrawingHead; strokes: StrokeData[] }
  | { type: 'drawing-change'; change: ChangeDrawingInput }
  | { type: 'page-request'; request: string };

/** The part of the Anthropic client a drawing turn uses (tests give a stand-in). */
export interface StreamingClient {
  beta: { messages: { stream: Anthropic['beta']['messages']['stream'] } };
}

export interface DrawingTurnOptions {
  client: StreamingClient;
  /** `claude-opus-5-5` unless `ASSISTANT_MODEL` says otherwise. */
  model: string;
  /** How hard the model thinks: drawing is quick work, `low` by default. */
  effort?: 'low' | 'medium' | 'high';
  turns: ChatTurn[];
  canvas: CanvasInfo | null;
  language: 'bg' | 'en';
  signal?: AbortSignal;
}

/** The painting and its drawings in words, added to the last request. */
export function canvasText(canvas: CanvasInfo | null): string {
  if (!canvas) return 'The painting is not open yet; it opens for a drawing.';
  const lines = [`The painting is ${canvas.width} × ${canvas.height} pixels.`];
  if (canvas.drawings.length === 0) lines.push('No drawings on it yet.');
  for (const drawing of canvas.drawings) {
    lines.push(
      `Drawing [${drawing.id}] "${drawing.name}" at ${drawing.x},${drawing.y}, ${drawing.width} × ${drawing.height}.`,
    );
    if (drawing.strokes?.length) {
      lines.push('Its strokes:', ...drawing.strokes.map((stroke) => JSON.stringify(stroke)));
    }
  }
  if (canvas.selected) lines.push(`Selected: [${canvas.selected}].`);
  return lines.join('\n');
}

/**
 * The last 12 turns of the conversation, starting with the person (the APIs want that), and
 * what to add to the last request: the painting and the language to answer in.
 */
export function recentTurns(
  turns: ChatTurn[],
  canvas: CanvasInfo | null,
  language: 'bg' | 'en',
): { turns: ChatTurn[]; context: string } {
  const recent = turns.filter((turn) => turn.text.trim()).slice(-12);
  while (recent[0]?.role === 'assistant') recent.shift();
  const answerIn = language === 'bg' ? 'Bulgarian' : 'English';
  return { turns: recent, context: `${canvasText(canvas)}\nAnswer in ${answerIn}.` };
}

/** The conversation as the Messages API takes it: the last request with the painting. */
export function drawingMessages(
  turns: ChatTurn[],
  canvas: CanvasInfo | null,
  language: 'bg' | 'en',
): Anthropic.Beta.BetaMessageParam[] {
  const { turns: recent, context } = recentTurns(turns, canvas, language);
  return recent.map((turn, index) => {
    if (index < recent.length - 1 || turn.role !== 'user') {
      return { role: turn.role, content: turn.text };
    }
    return {
      role: 'user',
      content: [
        { type: 'text', text: turn.text },
        { type: 'text', text: context },
      ],
    };
  });
}

/**
 * One turn of the drawing assistant: Claude answers with a sentence and a tool call, and the
 * strokes of `draw_picture` are given one by one while they stream in (eager input streaming),
 * the whole drawing at the end, checked again as a whole. A failing or refusing model, or a
 * drawing cut off by the token limit, is `AssistantUnavailableError`.
 */
export async function* streamDrawingTurn({
  client,
  model,
  effort = 'low',
  turns,
  canvas,
  language,
  signal,
}: DrawingTurnOptions): AsyncGenerator<DrawEvent> {
  const messages = drawingMessages(turns, canvas, language);
  if (messages.length === 0) return;
  let stream: ReturnType<StreamingClient['beta']['messages']['stream']>;
  try {
    stream = client.beta.messages.stream(
      {
        model,
        max_tokens: 32000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort },
        system: [{ type: 'text', text: drawingSystemPrompt, cache_control: { type: 'ephemeral' } }],
        tools: drawingTools as unknown as Anthropic.Beta.BetaToolUnion[],
        tool_choice: { type: 'auto' },
        messages,
      },
      { signal },
    );
  } catch (error) {
    throw new AssistantUnavailableError(error);
  }

  // The open content blocks by their index: a text, or a tool call with what came of its input.
  const blocks = new Map<
    number,
    { kind: 'text' } | { kind: 'tool'; name: string; json: string; scanner: StrokeScanner }
  >();
  let drawingId: string | null = null;
  let head: DrawingHead | null = null;
  let sent = 0;

  try {
    for await (const event of stream) {
      if (event.type === 'content_block_start') {
        const block = event.content_block;
        if (block.type === 'text') blocks.set(event.index, { kind: 'text' });
        else if (block.type === 'tool_use') {
          blocks.set(event.index, {
            kind: 'tool',
            name: block.name,
            json: '',
            scanner: new StrokeScanner(),
          });
          if (block.name === 'draw_picture') drawingId = `drawing-${randomUUID()}`;
        }
      } else if (event.type === 'content_block_delta') {
        const block = blocks.get(event.index);
        if (event.delta.type === 'text_delta' && block?.kind === 'text' && event.delta.text) {
          yield { type: 'text', text: event.delta.text };
        } else if (event.delta.type === 'input_json_delta' && block?.kind === 'tool') {
          block.json += event.delta.partial_json;
          if (block.name !== 'draw_picture' || !drawingId) continue;
          const found = block.scanner.push(event.delta.partial_json);
          if (found.head && !head) {
            head = found.head;
            yield { type: 'drawing-start', id: drawingId, head };
          }
          for (const stroke of found.strokes) {
            yield { type: 'stroke', drawingId, index: sent, stroke };
            sent += 1;
          }
        }
      } else if (event.type === 'content_block_stop') {
        const block = blocks.get(event.index);
        if (block?.kind !== 'tool') continue;
        const input: unknown = parseJson(block.json);
        if (block.name === 'draw_picture' && drawingId) {
          const whole = drawPictureInput.safeParse(input);
          if (whole.success) {
            const { strokes, ...rest } = whole.data;
            if (!head) yield { type: 'drawing-start', id: drawingId, head: rest };
            yield { type: 'drawing', id: drawingId, head: rest, strokes };
          }
        } else if (block.name === 'change_drawing') {
          const change = changeDrawingInput.safeParse(input);
          if (change.success) yield { type: 'drawing-change', change: change.data };
        } else if (block.name === 'change_page') {
          const page = changePageInput.safeParse(input);
          if (page.success) yield { type: 'page-request', request: page.data.request };
        }
      }
    }
    const message = await stream.finalMessage();
    if (message.stop_reason === 'refusal') {
      throw new AssistantUnavailableError(new Error('The model declined the request.'));
    }
    if (message.stop_reason === 'max_tokens' && drawingId && sent === 0) {
      throw new AssistantUnavailableError(new Error('The drawing was cut off.'));
    }
  } catch (error) {
    if (error instanceof AssistantUnavailableError) throw error;
    throw new AssistantUnavailableError(error);
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
