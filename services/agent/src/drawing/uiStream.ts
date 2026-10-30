import { createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from 'ai';

import type { DrawEvent } from './streamDrawing.js';

/** What the studio's chat reads (`AssistantMessage` there): text and the drawing parts. */
type DrawingMessage = UIMessage<
  never,
  {
    'drawing-start': Record<string, unknown>;
    stroke: Record<string, unknown>;
    drawing: Record<string, unknown>;
    'drawing-change': Record<string, unknown>;
    proposal: Record<string, unknown>;
  }
>;

/** What a page request gives: the answer in words and maybe a proposal (from `runAssistant`). */
export interface PageAnswer {
  text: string;
  proposal: Record<string, unknown> | null;
}

export interface DrawingStreamOptions {
  events: AsyncIterable<DrawEvent>;
  /** Answers a request about the page itself; without it, says it cannot. */
  onPageRequest?: (request: string) => Promise<PageAnswer>;
  /** Said when something fails after the answer began (the studio shows it as text). */
  failedText: string;
  noPageText: string;
}

/**
 * The drawing turn as the AI SDK's UI message stream (`x-vercel-ai-ui-message-stream: v1`):
 * text parts, `data-drawing-start` and `data-stroke` (transient: only drawn, not kept in the
 * conversation), `data-drawing` (kept, to draw it again), `data-drawing-change`, and for a page
 * request the page assistant's answer with its `data-proposal`.
 */
export function drawingUIStream({
  events,
  onPageRequest,
  failedText,
  noPageText,
}: DrawingStreamOptions): ReadableStream {
  return createUIMessageStream<DrawingMessage>({
    execute: async ({ writer }) => {
      let textId = 0;
      let open: string | null = null;
      const text = (delta: string) => {
        if (!open) {
          textId += 1;
          open = `text-${textId}`;
          writer.write({ type: 'text-start', id: open });
        }
        writer.write({ type: 'text-delta', id: open, delta });
      };
      const close = () => {
        if (open) writer.write({ type: 'text-end', id: open });
        open = null;
      };
      writer.write({ type: 'start' });
      try {
        for await (const event of events) {
          if (event.type === 'text') {
            text(event.text);
            continue;
          }
          close();
          switch (event.type) {
            case 'drawing-start':
              writer.write({
                type: 'data-drawing-start',
                data: { id: event.id, ...event.head },
                transient: true,
              });
              break;
            case 'stroke':
              writer.write({
                type: 'data-stroke',
                data: { drawingId: event.drawingId, index: event.index, stroke: event.stroke },
                transient: true,
              });
              break;
            case 'drawing':
              writer.write({
                type: 'data-drawing',
                id: event.id,
                data: { id: event.id, ...event.head, strokes: event.strokes },
              });
              break;
            case 'drawing-change':
              writer.write({ type: 'data-drawing-change', data: event.change, transient: true });
              break;
            case 'page-request': {
              const answer = onPageRequest ? await onPageRequest(event.request) : null;
              text(answer?.text || noPageText);
              close();
              if (answer?.proposal) {
                const id = String(answer.proposal.id ?? 'proposal');
                writer.write({ type: 'data-proposal', id, data: answer.proposal });
              }
              break;
            }
          }
        }
      } catch {
        text(failedText);
      }
      close();
      writer.write({ type: 'finish' });
    },
  });
}

/**
 * Waits for the first event, so a model that fails at once is an error before anything is
 * answered (the API and the dev server answer 503, and the studio draws from its library); the
 * events after it come as they are made.
 */
export async function afterFirstEvent<T>(events: AsyncIterable<T>): Promise<AsyncIterable<T>> {
  const iterator = events[Symbol.asyncIterator]();
  const first = await iterator.next();
  return {
    async *[Symbol.asyncIterator]() {
      if (first.done) return;
      yield first.value;
      for (;;) {
        const next = await iterator.next();
        if (next.done) return;
        yield next.value;
      }
    },
  };
}

/** The same as an HTTP answer (a `Response` with the stream's headers). */
export function drawingResponse(options: DrawingStreamOptions): Response {
  return createUIMessageStreamResponse({ stream: drawingUIStream(options) });
}
