import type { GenerateContentResponse } from '@google/genai';
import { describe, expect, it } from 'vitest';

import { AssistantUnavailableError } from '../assistant.js';
import { assistantSettings, drawingProvider } from '../backend.js';
import { type GeminiClient, geminiMessages, geminiModel } from '../geminiModel.js';
import {
  geminiContents,
  type GeminiStreamingClient,
  streamGeminiDrawingTurn,
} from './geminiDrawing.js';
import { LineReader } from './lineReader.js';
import { afterFirstEvent } from './uiStream.js';
import { canvasText, type DrawEvent } from './streamDrawing.js';

const stroke = (points: string) => ({
  points,
  brush: 'pen' as const,
  color: '#2a2522',
  width: 2,
});

const answer = [
  'SAY Рисувам дракон.',
  'DRAW {"name":"Дракон","style":{"kind":"custom","description":"като детска рисунка"},"place":"top-right"}',
  JSON.stringify(stroke('10,10 90,90')),
  `S ${JSON.stringify(stroke('90,10 10,90'))}`,
  'END',
].join('\n');

/** A text cut into pieces of a few characters, as a model streams it. */
const pieces = (text: string, size: number) =>
  Array.from({ length: Math.ceil(text.length / size) }, (_, index) =>
    text.slice(index * size, index * size + size),
  );

function readAll(text: string, size = 7): DrawEvent[] {
  let id = 0;
  const reader = new LineReader(() => `d${(id += 1)}`);
  return [...pieces(text, size).flatMap((piece) => reader.push(piece)), ...reader.end()];
}

describe('LineReader', () => {
  it('gives the sentence, the start, each stroke as its line ends and the whole drawing', () => {
    let id = 0;
    const reader = new LineReader(() => `d${(id += 1)}`);
    const [say, head, first, second, end] = answer.split('\n');
    expect(reader.push(`${say}\n${head}\n`)).toEqual([
      { type: 'text', text: 'Рисувам дракон.' },
      {
        type: 'drawing-start',
        id: 'd1',
        head: {
          name: 'Дракон',
          style: { kind: 'custom', description: 'като детска рисунка' },
          place: 'top-right',
        },
      },
    ]);
    // A stroke is given when its line ends, not before.
    expect(reader.push(first!.slice(0, 20))).toEqual([]);
    expect(reader.push(`${first!.slice(20)}\n`)).toEqual([
      { type: 'stroke', drawingId: 'd1', index: 0, stroke: stroke('10,10 90,90') },
    ]);
    expect(reader.push(`${second}\n${end}`)).toEqual([
      { type: 'stroke', drawingId: 'd1', index: 1, stroke: stroke('90,10 10,90') },
    ]);
    expect(reader.end()).toEqual([
      expect.objectContaining({
        type: 'drawing',
        id: 'd1',
        strokes: [stroke('10,10 90,90'), stroke('90,10 10,90')],
      }),
    ]);
  });

  it('reads a drawing drawn again, changes, page requests and more sentences', () => {
    const events = readAll(
      [
        'SAY Добавям пламъци.',
        'DRAW {"name":"Ракета","style":{"kind":"illustration"},"replaces":"drawing-7"}',
        JSON.stringify(stroke('1,1 2,2')),
        'CHANGE {"target":"drawing-7","change":"right","amount":80}',
        'SAY И я местя.',
        'PAGE направи заглавието по-голямо',
      ].join('\n'),
    );
    expect(events.map((event) => event.type)).toEqual([
      'text',
      'drawing-start',
      'stroke',
      'drawing-change',
      'text',
      'page-request',
      'drawing',
    ]);
    expect(events[1]).toMatchObject({ head: { replaces: 'drawing-7' } });
    expect(events[4]).toEqual({ type: 'text', text: ' И я местя.' });
    expect(events[5]).toEqual({ type: 'page-request', request: 'направи заглавието по-голямо' });
  });

  it('leaves out what does not fit, and a drawing without strokes', () => {
    const events = readAll(
      [
        '```',
        'DRAW {"name":"Нищо"}',
        JSON.stringify(stroke('1,1 2,2')),
        'END',
        'DRAW {"name":"Котка","style":{"kind":"sketch"}}',
        '{"points":"1,1","brush":"crayon","color":"red","width":2}',
        'not a stroke',
        'END',
        'CHANGE {"change":"explode"}',
        'Свободен текст.',
        '```',
      ].join('\n'),
    );
    expect(events).toEqual([
      expect.objectContaining({
        type: 'drawing-start',
        head: expect.objectContaining({ name: 'Котка' }),
      }),
      { type: 'text', text: 'Свободен текст.' },
    ]);
  });

  it('keeps at most 120 strokes of a drawing', () => {
    const lines = ['DRAW {"name":"Звезди","style":{"kind":"outline"}}'];
    for (let index = 0; index < 130; index += 1) lines.push(JSON.stringify(stroke('1,1 2,2')));
    const events = readAll(lines.join('\n'), 400);
    expect(events.filter((event) => event.type === 'stroke')).toHaveLength(120);
  });
});

describe('the painting for the model', () => {
  it('lists the strokes of the drawings that came with them', () => {
    const text = canvasText({
      width: 1000,
      height: 600,
      drawings: [
        {
          id: 'a',
          name: 'Ракета',
          x: 1,
          y: 2,
          width: 300,
          height: 300,
          strokes: [stroke('1,1 2,2')],
        },
        { id: 'b', name: 'Котка', x: 5, y: 6, width: 100, height: 100 },
      ],
      selected: 'a',
    });
    expect(text).toBe(
      [
        'The painting is 1000 × 600 pixels.',
        'Drawing [a] "Ракета" at 1,2, 300 × 300.',
        'Its strokes:',
        JSON.stringify(stroke('1,1 2,2')),
        'Drawing [b] "Котка" at 5,6, 100 × 100.',
        'Selected: [a].',
      ].join('\n'),
    );
  });
});

/** A Gemini client that streams the given text in pieces, or fails. */
function streamingClient(texts: string[] | Error) {
  const requests: unknown[] = [];
  const client: GeminiStreamingClient = {
    models: {
      generateContentStream: async (params) => {
        requests.push(params);
        if (texts instanceof Error) throw texts;
        return (async function* () {
          for (const text of texts) {
            yield {
              candidates: [{ content: { role: 'model', parts: [{ text }] } }],
            } as GenerateContentResponse;
          }
        })();
      },
    },
  };
  return { client, requests };
}

async function collect(events: AsyncIterable<DrawEvent>): Promise<DrawEvent[]> {
  const all: DrawEvent[] = [];
  for await (const event of events) all.push(event);
  return all;
}

describe('streamGeminiDrawingTurn', () => {
  it('streams the drawing as its lines come, with the painting in the last request', async () => {
    const { client, requests } = streamingClient(pieces(answer, 11));
    const events = await collect(
      streamGeminiDrawingTurn({
        client,
        model: 'gemini-flash-latest',
        turns: [
          { role: 'assistant', text: 'Здравейте!' },
          { role: 'user', text: 'нарисувай ракета' },
          { role: 'assistant', text: 'Рисувам ракета. [Drew "Ракета".]' },
          { role: 'user', text: 'нарисувай дракон' },
        ],
        canvas: null,
        language: 'bg',
      }),
    );
    expect(events.map((event) => event.type)).toEqual([
      'text',
      'drawing-start',
      'stroke',
      'stroke',
      'drawing',
    ]);
    expect(requests[0]).toMatchObject({
      model: 'gemini-flash-latest',
      contents: [
        { role: 'user', parts: [{ text: 'нарисувай ракета' }] },
        { role: 'model', parts: [{ text: 'Рисувам ракета. [Drew "Ракета".]' }] },
        {
          role: 'user',
          parts: [{ text: expect.stringMatching(/^нарисувай дракон\n\nThe painting is not open/) }],
        },
      ],
      config: { systemInstruction: expect.stringContaining('DRAW') },
    });
  });

  it('leaves out what the model thought on the way', async () => {
    const client: GeminiStreamingClient = {
      models: {
        generateContentStream: async () =>
          (async function* () {
            yield {
              candidates: [
                {
                  content: {
                    parts: [{ text: 'SAY thinking', thought: true }, { text: 'SAY Готово.' }],
                  },
                },
              ],
            } as GenerateContentResponse;
          })(),
      },
    };
    const events = await collect(
      streamGeminiDrawingTurn({
        client,
        model: 'm',
        turns: [{ role: 'user', text: 'здравей' }],
        canvas: null,
        language: 'bg',
      }),
    );
    expect(events).toEqual([{ type: 'text', text: 'Готово.' }]);
  });

  it('says the model is unavailable when it fails or blocks, and asks nothing for no words', async () => {
    const failing = streamingClient(new Error('403 free tier'));
    await expect(
      collect(
        streamGeminiDrawingTurn({
          client: failing.client,
          model: 'm',
          turns: [{ role: 'user', text: 'нарисувай' }],
          canvas: null,
          language: 'bg',
        }),
      ),
    ).rejects.toBeInstanceOf(AssistantUnavailableError);

    const blocking: GeminiStreamingClient = {
      models: {
        generateContentStream: async () =>
          (async function* () {
            yield { promptFeedback: { blockReason: 'SAFETY' } } as GenerateContentResponse;
          })(),
      },
    };
    await expect(
      collect(
        streamGeminiDrawingTurn({
          client: blocking,
          model: 'm',
          turns: [{ role: 'user', text: 'нарисувай' }],
          canvas: null,
          language: 'bg',
        }),
      ),
    ).rejects.toBeInstanceOf(AssistantUnavailableError);

    const silent = streamingClient([]);
    expect(
      await collect(
        streamGeminiDrawingTurn({
          client: silent.client,
          model: 'm',
          turns: [{ role: 'assistant', text: 'Здравейте!' }],
          canvas: null,
          language: 'bg',
        }),
      ),
    ).toEqual([]);
    expect(silent.requests).toEqual([]);
    expect(geminiContents([], null, 'en')).toEqual([]);
  });
});

describe('geminiModel', () => {
  it('puts tool calls and their answers in the shape of the Gemini API', () => {
    const made = new Map([
      ['c1', { functionCall: { id: 'g1', name: 'outline', args: {} }, thoughtSignature: 'sig' }],
    ]);
    expect(
      geminiMessages(
        [
          { role: 'user', content: 'Направи заглавието синьо' },
          {
            role: 'assistant',
            content: 'Гледам страницата.',
            toolCalls: [
              { id: 'c1', name: 'outline', input: {} },
              { id: 'c2', name: 'find', input: { text: 'Моят блог' } },
            ],
          },
          { role: 'tool', toolCallId: 'c1', content: 'root > hero' },
          { role: 'tool', toolCallId: 'c2', content: 'hero-title' },
        ],
        made,
      ),
    ).toEqual([
      { role: 'user', parts: [{ text: 'Направи заглавието синьо' }] },
      {
        role: 'model',
        parts: [
          { text: 'Гледам страницата.' },
          // The model's own part, with its thought signature.
          { functionCall: { id: 'g1', name: 'outline', args: {} }, thoughtSignature: 'sig' },
          { functionCall: { name: 'find', args: { text: 'Моят блог' } } },
        ],
      },
      {
        role: 'user',
        parts: [
          { functionResponse: { id: 'g1', name: 'outline', response: { output: 'root > hero' } } },
          { functionResponse: { name: 'find', response: { output: 'hero-title' } } },
        ],
      },
    ]);
  });

  it('answers with the text and tool calls of the model, and sends its calls back as made', async () => {
    const requests: Parameters<GeminiClient['models']['generateContent']>[0][] = [];
    const call = { functionCall: { name: 'outline', args: { depth: 2 } }, thoughtSignature: 'sig' };
    const client: GeminiClient = {
      models: {
        generateContent: async (params) => {
          requests.push(structuredClone(params));
          return {
            candidates: [
              { content: { parts: [{ text: 'hmm', thought: true }, { text: 'Гледам.' }, call] } },
            ],
          } as GenerateContentResponse;
        },
      },
    };
    const model = geminiModel(client, { model: 'gemini-flash-latest' });
    const tools = [{ name: 'outline', description: 'The page.', inputSchema: { type: 'object' } }];
    const turn = await model.generate({
      system: 'Rules.',
      messages: [{ role: 'user', content: 'Здравей' }],
      tools,
    });
    expect(turn).toEqual({
      text: 'Гледам.',
      toolCalls: [{ id: 'call-1', name: 'outline', input: { depth: 2 } }],
    });
    expect(requests[0]).toMatchObject({
      model: 'gemini-flash-latest',
      config: {
        systemInstruction: 'Rules.',
        tools: [
          {
            functionDeclarations: [
              {
                name: 'outline',
                description: 'The page.',
                parametersJsonSchema: { type: 'object' },
              },
            ],
          },
        ],
      },
    });

    await model.generate({
      system: 'Rules.',
      messages: [
        { role: 'user', content: 'Здравей' },
        { role: 'assistant', content: 'Гледам.', toolCalls: turn.toolCalls },
        { role: 'tool', toolCallId: 'call-1', content: 'root' },
      ],
      tools,
    });
    expect(requests[1]?.contents).toContainEqual({
      role: 'model',
      parts: [{ text: 'Гледам.' }, call],
    });

    const blocked = geminiModel(
      {
        models: {
          generateContent: async () =>
            ({ promptFeedback: { blockReason: 'SAFETY' } }) as GenerateContentResponse,
        },
      },
      { model: 'm' },
    );
    await expect(blocked.generate({ system: '', messages: [], tools: [] })).rejects.toThrow(
      /blocked/,
    );
  });
});

describe('assistantSettings', () => {
  it('takes the provider from the environment, with its key and model', () => {
    expect(assistantSettings({ ASSISTANT_PROVIDER: 'gemini', GEMINI_API_KEY: ' g ' })).toEqual({
      provider: 'gemini',
      apiKey: 'g',
    });
    expect(
      assistantSettings({
        ASSISTANT_PROVIDER: 'Claude',
        ANTHROPIC_API_KEY: 'a',
        GEMINI_API_KEY: 'g',
        ASSISTANT_MODEL: 'claude-sonnet-5-5',
      }),
    ).toEqual({ provider: 'claude', apiKey: 'a', model: 'claude-sonnet-5-5' });
  });

  it('takes the provider whose key is there, and none without a key', () => {
    expect(assistantSettings({ GEMINI_API_KEY: 'g' })).toMatchObject({ provider: 'gemini' });
    expect(assistantSettings({ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g' })).toMatchObject({
      provider: 'claude',
    });
    expect(assistantSettings({ ASSISTANT_PROVIDER: 'gemini', ANTHROPIC_API_KEY: 'a' })).toBeNull();
    expect(assistantSettings({ GEMINI_API_KEY: '  ' })).toBeNull();
    expect(drawingProvider({})).toBeNull();
    expect(drawingProvider({ GEMINI_API_KEY: 'g' })).toMatchObject({
      name: 'gemini',
      model: 'gemini-flash-latest',
    });
  });
});

describe('afterFirstEvent', () => {
  it('fails before anything is answered when the first event fails, and passes on the rest', async () => {
    async function* failing(): AsyncGenerator<number> {
      yield* [];
      throw new AssistantUnavailableError(new Error('no billing'));
    }
    await expect(afterFirstEvent(failing())).rejects.toBeInstanceOf(AssistantUnavailableError);

    let made = 0;
    async function* counting(): AsyncGenerator<number> {
      for (; made < 3;) {
        made += 1;
        yield made;
      }
    }
    const events = await afterFirstEvent(counting());
    // Only the first was asked for so far.
    expect(made).toBe(1);
    const all: number[] = [];
    for await (const event of events) all.push(event);
    expect(all).toEqual([1, 2, 3]);
    async function* nothing(): AsyncGenerator<number> {
      yield* [];
    }
    const none: number[] = [];
    for await (const event of await afterFirstEvent(nothing())) none.push(event);
    expect(none).toEqual([]);
  });
});
