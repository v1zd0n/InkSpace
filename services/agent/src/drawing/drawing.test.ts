import { describe, expect, it } from 'vitest';

import { AssistantUnavailableError } from '../assistant.js';
import { anthropicMessages, anthropicModel, type MessagesClient } from '../anthropicModel.js';
import { drawingTools } from './drawingTools.js';
import { StrokeScanner } from './strokeScanner.js';
import {
  canvasText,
  type DrawEvent,
  drawingMessages,
  type StreamingClient,
  streamDrawingTurn,
} from './streamDrawing.js';
import { turnsFromMessages } from './turns.js';
import { drawingUIStream } from './uiStream.js';

const rocket = {
  name: 'Ракета',
  style: { kind: 'illustration' },
  place: 'top-right',
  size: 0.35,
  strokes: [
    {
      points: '50,6 66,46 34,46',
      brush: 'pen',
      color: '#2a2522',
      width: 2.4,
      fill: '#ff8fab',
      closed: true,
    },
    { points: '40,72 50,94 60,72', brush: 'brush', color: '#f77f00', width: 2 },
  ],
};
const rocketJson = JSON.stringify(rocket);

/** A text cut into pieces of a few characters, as a model streams it. */
const pieces = (text: string, size: number) =>
  Array.from({ length: Math.ceil(text.length / size) }, (_, index) =>
    text.slice(index * size, index * size + size),
  );

describe('StrokeScanner', () => {
  it('gives the head once the strokes begin, and each stroke as soon as it closes', () => {
    const scanner = new StrokeScanner();
    const heads: unknown[] = [];
    const strokes: unknown[] = [];
    for (const piece of pieces(rocketJson, 7)) {
      const found = scanner.push(piece);
      if (found.head) heads.push(found.head);
      strokes.push(...found.strokes);
    }
    expect(heads).toEqual([
      { name: 'Ракета', style: { kind: 'illustration' }, place: 'top-right', size: 0.35 },
    ]);
    expect(strokes).toEqual(rocket.strokes);
    expect(scanner.strokes).toBe(2);
  });

  it('gives a stroke before the next one has come, and leaves out one that does not fit', () => {
    const scanner = new StrokeScanner();
    const start = rocketJson.slice(0, rocketJson.indexOf('},{') + 1);
    expect(scanner.push(start).strokes).toHaveLength(1);
    const bad = new StrokeScanner();
    const found = bad.push(
      '{"name":"X","style":{"kind":"sketch"},"strokes":[{"points":"1,1","brush":"pen","color":"red","width":2},{"points":"1,1 2,2","brush":"pen","color":"#000000","width":1}]}',
    );
    expect(found.strokes).toEqual([
      { points: '1,1 2,2', brush: 'pen', color: '#000000', width: 1 },
    ]);
  });

  it('is not misled by braces and brackets inside strings', () => {
    const scanner = new StrokeScanner();
    const found = scanner.push(
      '{"name":"A } ] {","style":{"kind":"custom","description":"[x] {y}"},"strokes":[{"points":"1,1 2,2","brush":"pen","color":"#000000","width":1}]}',
    );
    expect(found.head?.name).toBe('A } ] {');
    expect(found.strokes).toHaveLength(1);
  });
});

/** Stream events as the Messages API sends them for an answer with text and a tool call. */
function answer(tool: string, input: string, text = 'Рисувам ракета.', stopReason = 'tool_use') {
  return [
    { type: 'message_start', message: {} },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...pieces(text, 4).map((part) => ({
      type: 'content_block_delta',
      index: 0,
      delta: { type: 'text_delta', text: part },
    })),
    { type: 'content_block_stop', index: 0 },
    {
      type: 'content_block_start',
      index: 1,
      content_block: { type: 'tool_use', id: 'toolu_1', name: tool, input: {} },
    },
    ...pieces(input, 11).map((part) => ({
      type: 'content_block_delta',
      index: 1,
      delta: { type: 'input_json_delta', partial_json: part },
    })),
    { type: 'content_block_stop', index: 1 },
    { type: 'message_delta', delta: { stop_reason: stopReason } },
    { type: 'message_stop' },
  ];
}

/** A stand-in for the Anthropic client that streams the events given and records the request. */
function fakeClient(events: unknown[], stopReason = 'tool_use') {
  const requests: Record<string, unknown>[] = [];
  const client: StreamingClient = {
    beta: {
      messages: {
        stream: ((params: Record<string, unknown>) => {
          requests.push(params);
          return {
            async *[Symbol.asyncIterator]() {
              for (const event of events) yield event;
            },
            finalMessage: async () => ({ stop_reason: stopReason, content: [] }),
          };
        }) as never,
      },
    },
  };
  return { client, requests };
}

async function collect(events: AsyncIterable<DrawEvent>) {
  const all: DrawEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

const turns = [{ role: 'user' as const, text: 'Нарисувай ракета горе вдясно' }];
const canvas = {
  width: 1280,
  height: 1600,
  drawings: [{ id: 'd1', name: 'Котка', x: 10, y: 20, width: 300, height: 300 }],
  selected: 'd1',
};

describe('streamDrawingTurn', () => {
  it('streams the sentence, the drawing as it comes and the whole drawing at the end', async () => {
    const { client, requests } = fakeClient(answer('draw_picture', rocketJson));
    const events = await collect(
      streamDrawingTurn({ client, model: 'claude-opus-5-5', turns, canvas, language: 'bg' }),
    );
    expect(
      events
        .filter((event) => event.type === 'text')
        .map((event) => event.text)
        .join(''),
    ).toBe('Рисувам ракета.');
    const kinds = events.filter((event) => event.type !== 'text').map((event) => event.type);
    expect(kinds).toEqual(['drawing-start', 'stroke', 'stroke', 'drawing']);
    const start = events.find((event) => event.type === 'drawing-start')!;
    const strokes = events.filter((event) => event.type === 'stroke');
    expect(strokes.map((event) => event.index)).toEqual([0, 1]);
    expect(strokes.every((event) => event.drawingId === (start as { id: string }).id)).toBe(true);
    expect(events.at(-1)).toMatchObject({
      type: 'drawing',
      head: { name: 'Ракета' },
      strokes: rocket.strokes,
    });

    // The request: the model, the cached prompt, the tools with eager streaming, the painting.
    const request = requests[0]!;
    expect(request).toMatchObject({
      model: 'claude-opus-5-5',
      output_config: { effort: 'low' },
      fallbacks: 'default',
      tool_choice: { type: 'auto' },
    });
    expect((request.system as { cache_control: unknown }[])[0]!.cache_control).toEqual({
      type: 'ephemeral',
    });
    expect(request.tools).toBe(drawingTools);
    expect(JSON.stringify(request.messages)).toContain('Drawing [d1] \\"Котка\\" at 10,20');
  });

  it('gives a change of a drawing and a request about the page', async () => {
    const change = await collect(
      streamDrawingTurn({
        client: fakeClient(answer('change_drawing', '{"target":"d1","change":"left","amount":240}'))
          .client,
        model: 'm',
        turns,
        canvas,
        language: 'bg',
      }),
    );
    expect(change.at(-1)).toEqual({
      type: 'drawing-change',
      change: { target: 'd1', change: 'left', amount: 240 },
    });
    const page = await collect(
      streamDrawingTurn({
        client: fakeClient(answer('change_page', '{"request":"по-голямо заглавие"}')).client,
        model: 'm',
        turns,
        canvas: null,
        language: 'bg',
      }),
    );
    expect(page.at(-1)).toEqual({ type: 'page-request', request: 'по-голямо заглавие' });
  });

  it('says the model is unavailable when it fails or declines, and asks nothing for no words', async () => {
    const failing: StreamingClient = {
      beta: {
        messages: {
          stream: (() => {
            throw new Error('down');
          }) as never,
        },
      },
    };
    await expect(
      collect(streamDrawingTurn({ client: failing, model: 'm', turns, canvas, language: 'bg' })),
    ).rejects.toBeInstanceOf(AssistantUnavailableError);
    const declined = fakeClient(answer('draw_picture', rocketJson), 'refusal');
    await expect(
      collect(
        streamDrawingTurn({ client: declined.client, model: 'm', turns, canvas, language: 'bg' }),
      ),
    ).rejects.toBeInstanceOf(AssistantUnavailableError);
    const none = fakeClient([]);
    expect(
      await collect(
        streamDrawingTurn({ client: none.client, model: 'm', turns: [], canvas, language: 'bg' }),
      ),
    ).toEqual([]);
    expect(none.requests).toEqual([]);
  });
});

describe('the conversation for the model', () => {
  it('turns the studio messages into words, with what was drawn in brackets', () => {
    expect(
      turnsFromMessages([
        { role: 'user', parts: [{ type: 'text', text: 'нарисувай ракета' }] },
        {
          role: 'assistant',
          parts: [
            { type: 'text', text: 'Рисувам ракета.' },
            { type: 'data-drawing', data: { name: 'Ракета' } },
          ],
        },
        { role: 'system', parts: [{ type: 'text', text: 'ignored' }] },
        { role: 'user', parts: [{ type: 'file' }] },
      ]),
    ).toEqual([
      { role: 'user', text: 'нарисувай ракета' },
      { role: 'assistant', text: 'Рисувам ракета. [Drew "Ракета".]' },
    ]);
  });

  it('starts with the person, keeps the last twelve turns and adds the painting to the last', () => {
    const many = Array.from({ length: 20 }, (_, index) => ({
      role: index % 2 ? ('assistant' as const) : ('user' as const),
      text: `turn ${index}`,
    }));
    const messages = drawingMessages([...many, { role: 'user', text: 'last' }], null, 'en');
    expect(messages[0]!.role).toBe('user');
    expect(messages.length).toBeLessThanOrEqual(12);
    expect(JSON.stringify(messages.at(-1))).toContain('The painting is not open yet');
    expect(JSON.stringify(messages.at(-1))).toContain('Answer in English.');
    expect(canvasText({ ...canvas, drawings: [], selected: null })).toBe(
      'The painting is 1280 × 1600 pixels.\nNo drawings on it yet.',
    );
  });
});

/** The chunks of a UI message stream. */
async function chunks(stream: ReadableStream) {
  const all: { type: string; [key: string]: unknown }[] = [];
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return all;
    all.push(value as { type: string });
  }
}

describe('drawingUIStream', () => {
  async function* events(): AsyncGenerator<DrawEvent> {
    yield { type: 'text', text: 'Рисувам ' };
    yield { type: 'text', text: 'ракета.' };
    yield { type: 'drawing-start', id: 'd9', head: { name: 'Ракета', style: { kind: 'sketch' } } };
    yield { type: 'stroke', drawingId: 'd9', index: 0, stroke: rocket.strokes[1] as never };
    yield {
      type: 'drawing',
      id: 'd9',
      head: { name: 'Ракета', style: { kind: 'sketch' } },
      strokes: [],
    };
    yield { type: 'page-request', request: 'заглавие' };
  }

  it('writes text, transient strokes, the kept drawing and the page answer with its proposal', async () => {
    const all = await chunks(
      drawingUIStream({
        events: events(),
        onPageRequest: async () => ({
          text: 'Предлагам заглавие.',
          proposal: { id: 'p1', operations: [] },
        }),
        failedText: 'failed',
        noPageText: 'no page',
      }),
    );
    expect(all.map((chunk) => chunk.type)).toEqual([
      'start',
      'text-start',
      'text-delta',
      'text-delta',
      'text-end',
      'data-drawing-start',
      'data-stroke',
      'data-drawing',
      'text-start',
      'text-delta',
      'text-end',
      'data-proposal',
      'finish',
    ]);
    expect(all.find((chunk) => chunk.type === 'data-stroke')).toMatchObject({
      transient: true,
      data: { drawingId: 'd9', index: 0 },
    });
    expect(all.find((chunk) => chunk.type === 'data-drawing')).toMatchObject({ id: 'd9' });
  });

  it('says it failed when the events fail midway', async () => {
    async function* broken(): AsyncGenerator<DrawEvent> {
      yield { type: 'text', text: 'Рисувам' };
      throw new Error('cut');
    }
    const all = await chunks(
      drawingUIStream({ events: broken(), failedText: 'Спря.', noPageText: '' }),
    );
    expect(all.filter((chunk) => chunk.type === 'text-delta').map((chunk) => chunk.delta)).toEqual([
      'Рисувам',
      'Спря.',
    ]);
  });
});

describe('anthropicModel', () => {
  it('puts tool calls and their answers in the shape of the Messages API', () => {
    expect(
      anthropicMessages([
        { role: 'user', content: 'по-голямо заглавие' },
        {
          role: 'assistant',
          content: 'Чета.',
          toolCalls: [{ id: 't1', name: 'read_outline', input: {} }],
        },
        { role: 'tool', toolCallId: 't1', content: '{"ok":true}' },
      ]),
    ).toEqual([
      { role: 'user', content: 'по-голямо заглавие' },
      {
        role: 'assistant',
        content: [
          { type: 'text', text: 'Чета.' },
          { type: 'tool_use', id: 't1', name: 'read_outline', input: {} },
        ],
      },
      {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 't1', content: '{"ok":true}' }],
      },
    ]);
  });

  it('answers with the text and tool calls of the model, and fails on a refusal', async () => {
    const requests: Record<string, unknown>[] = [];
    let stopReason = 'tool_use';
    const client: MessagesClient = {
      beta: {
        messages: {
          create: (async (params: Record<string, unknown>) => {
            requests.push(params);
            return {
              stop_reason: stopReason,
              content: [
                { type: 'text', text: 'Да.' },
                { type: 'tool_use', id: 't2', name: 'remove_block', input: { id: 'b1' } },
              ],
            };
          }) as never,
        },
      },
    };
    const model = anthropicModel(client, { model: 'claude-opus-5-5' });
    const turn = await model.generate({
      system: 'help',
      messages: [{ role: 'user', content: 'махни' }],
      tools: [{ name: 'remove_block', description: 'd', inputSchema: { type: 'object' } }],
    });
    expect(turn).toEqual({
      text: 'Да.',
      toolCalls: [{ id: 't2', name: 'remove_block', input: { id: 'b1' } }],
    });
    expect(requests[0]).toMatchObject({
      model: 'claude-opus-5-5',
      tools: [{ name: 'remove_block', description: 'd', input_schema: { type: 'object' } }],
    });
    stopReason = 'refusal';
    await expect(
      model.generate({ system: 's', messages: [{ role: 'user', content: 'x' }], tools: [] }),
    ).rejects.toThrow('declined');
  });
});
