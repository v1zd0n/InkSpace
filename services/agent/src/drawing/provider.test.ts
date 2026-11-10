import { describe, expect, it, vi } from 'vitest';

import {
  compactCanvas,
  generateDrawing,
  providerSettings,
  providerStatus,
  readGroqPlan,
} from './provider.js';
import type { DrawingRequest } from './protocol.js';

const request: DrawingRequest = {
  language: 'bg',
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'Добави синя шапка' }] }],
  canvas: {
    width: 1000,
    height: 600,
    selected: 'fox',
    image: 'data:image/jpeg;base64,YWJj',
    drawings: [
      {
        id: 'fox',
        name: 'Лисица',
        x: 0,
        y: 0,
        width: 200,
        height: 200,
        strokes: [{ points: '10,20 30,40', color: '#ff0000', brush: 'pen', width: 1 }],
      },
    ],
  },
};
const plan = {
  text: 'Добавям синя шапка.',
  artwork: {
    target: 'fox',
    name: 'Лисица',
    style: { kind: 'illustration' },
    paths: [{ d: 'M20 20 L40 20 L30 5 Z', color: '#0000ff', fill: '#0000ff', width: 1 }],
  },
};
const settings = {
  provider: 'gemini' as const,
  apiKey: 'test-secret',
  model: 'gemini-test',
  timeoutMs: 1000,
};
const geminiAnswer = () =>
  new Response(
    JSON.stringify({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(plan) }] } }],
    }),
  );

describe('cloud drawing providers', () => {
  it('expands compact stars, ellipses, rectangles, lines and paths into validated geometry', () => {
    const compact = readGroqPlan({
      text: 'Готово',
      name: 'Небе',
      paths: [
        ['star', 50, 15, 10, 4, '#ffff00', 1, '#ffff00'],
        ['ellipse', 50, 50, 10, 5, '#ff0000', 0, '#ff0000'],
        ['rect', 20, 70, 30, 20, '#000000', 1, '#ffffff'],
        ['line', 10, 10, 20, 20, '#000000', 1],
        ['path', 'M1 1 L2 2', '#000000', 1],
        ['circle', 70, 70, 5, '#f00', 1, 'none'],
      ],
    });
    expect(compact.artwork?.paths).toHaveLength(6);
    expect(compact.artwork?.paths[1]?.width).toBe(0.3);
    expect(compact.artwork?.paths[5]).toMatchObject({ color: '#ff0000' });
    expect(compact.artwork?.paths[5]).not.toHaveProperty('fill');
    expect(() =>
      readGroqPlan({ text: 'x', name: 'x', paths: [['ellipse', 20, 20, -5, 5, '#000000', 1]] }),
    ).toThrow();
  });
  it('reads the visible canvas with vision before using the stronger text drawing model', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'An orange fox with a red scarf.' } }],
          }),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(plan) } }],
          }),
        ),
      );
    const result = await generateDrawing(
      request,
      { ...settings, provider: 'groq', model: 'openai/gpt-oss-120b' },
      new AbortController().signal,
      send,
    );
    expect(result.drawing?.replaces).toBe('fox');
    expect(send).toHaveBeenCalledTimes(2);
    expect(JSON.parse(send.mock.calls[0]![1]!.body as string)).toMatchObject({
      max_completion_tokens: 200,
    });
    expect(send.mock.calls[1]![1]!.body).toContain('An orange fox with a red scarf.');
  });
  it('chooses cloud keys server-side and keeps explicit local inference optional', () => {
    expect(providerSettings({})).toMatchObject({ provider: 'gemini', apiKey: '' });
    expect(providerSettings({ GROQ_API_KEY: ' groq-secret ' })).toMatchObject({
      provider: 'groq',
      apiKey: 'groq-secret',
    });
    expect(
      providerSettings({
        DRAWING_PROVIDER: 'gemini',
        GEMINI_API_KEY: 'gemini',
        GROQ_API_KEY: 'groq',
      }),
    ).toMatchObject({ provider: 'gemini', apiKey: 'gemini' });
    expect(providerSettings({ DRAWING_PROVIDER: 'ollama' })).toMatchObject({
      baseUrl: 'http://127.0.0.1:11434',
    });
  });
  it('compacts visual context to indexed colour and bounds without losing original geometry', () => {
    const compact = compactCanvas(request);
    expect(compact).not.toHaveProperty('image');
    expect(compact.drawings?.[0]?.strokes?.[0]).toEqual({
      index: 0,
      color: '#ff0000',
      fill: undefined,
      width: 1,
      bounds: [10, 20, 30, 40],
    });
    expect(request.canvas?.drawings[0]?.strokes?.[0]?.points).toBe('10,20 30,40');
  });
  it('sends the canvas as image data and a JSON schema to Gemini and preserves old strokes', async () => {
    const send = vi.fn<typeof fetch>().mockImplementation(async () => geminiAnswer());
    const result = await generateDrawing(request, settings, new AbortController().signal, send);
    expect(result.drawing).toMatchObject({
      replaces: 'fox',
      strokes: [request.canvas!.drawings[0]!.strokes![0], expect.any(Object)],
    });
    const [, init] = send.mock.calls[0]!;
    expect(init?.headers).toMatchObject({ 'x-goog-api-key': 'test-secret' });
    const body = JSON.parse(init!.body as string);
    expect(body.contents[0].parts[0].inlineData).toEqual({ mimeType: 'image/jpeg', data: 'YWJj' });
    expect(body.generationConfig.responseJsonSchema.type).toBe('object');
    expect(JSON.stringify(body)).not.toContain('test-secret');
  });
  it('sends Groq vision requests with JSON mode and validates its output', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(plan) } }],
        }),
      ),
    );
    const result = await generateDrawing(
      request,
      { ...settings, provider: 'groq', model: 'qwen/qwen3.8-27b' },
      new AbortController().signal,
      send,
    );
    expect(result.drawing?.replaces).toBe('fox');
    const body = JSON.parse(send.mock.calls[0]![1]!.body as string);
    expect(body).toMatchObject({ max_completion_tokens: 900, reasoning_effort: 'none' });
    expect(body.messages[1].content[1]).toMatchObject({
      type: 'image_url',
      image_url: { url: request.canvas!.image },
    });
  });
  it('distinguishes a refused free tier, invalid keys and quota and does not retry those errors', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: { message: 'The Gemini API free tier is not available for this project.' },
        }),
        { status: 403 },
      ),
    );
    await expect(
      generateDrawing(request, settings, new AbortController().signal, send),
    ).rejects.toMatchObject({ code: 'drawing_free_unavailable' });
    expect(send).toHaveBeenCalledTimes(1);
    send.mockReset().mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(
      generateDrawing(request, settings, new AbortController().signal, send),
    ).rejects.toMatchObject({ code: 'drawing_quota', status: 429 });
    expect(send).toHaveBeenCalledTimes(1);
    send.mockReset().mockResolvedValue(new Response('{}', { status: 401 }));
    await expect(
      generateDrawing(request, settings, new AbortController().signal, send),
    ).rejects.toMatchObject({ code: 'drawing_key_invalid' });
  });
  it('never returns secrets in status and reports missing keys without network calls', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'));
    expect(await providerStatus({ ...settings, apiKey: '' }, send)).toMatchObject({
      state: 'key-missing',
    });
    expect(send).not.toHaveBeenCalled();
    const status = await providerStatus(settings, send);
    expect(status).toEqual({ provider: 'gemini', model: 'gemini-test', state: 'ready' });
    expect(JSON.stringify(status)).not.toContain('test-secret');
  });
});
