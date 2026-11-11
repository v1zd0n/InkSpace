import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, vi } from 'vitest';

import { pathStrokes, prepareArt } from './geometry.js';
import { createDrawingHandler, createDrawingServer } from './http.js';
import { hordeSettings } from './horde.js';
import { drawingSettings, drawingStatus, generateArt } from './ollama.js';
import { artPlanSchema, type DrawingRequest } from './protocol.js';

const path = { d: 'M10 80 Q50 10 90 80 Z', color: '#123456', width: 1, fill: '#ff0000' };
const request: DrawingRequest = {
  language: 'bg',
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'Нарисувай лисица' }] }],
};
const old = { points: '10,10 20,20', brush: 'pen', color: '#123456', width: 1 };
const canvas: DrawingRequest['canvas'] = {
  width: 1000,
  height: 600,
  selected: 'fox',
  drawings: [
    {
      id: 'fox',
      name: 'Лисица',
      x: 100,
      y: 20,
      width: 200,
      height: 200,
      strokes: [old, { ...old, color: '#eeeeee' }],
    },
  ],
};
const plan = () =>
  artPlanSchema.parse({
    text: 'Рисувам лисица.',
    artwork: { name: 'Лисица', style: { kind: 'illustration' }, paths: [path] },
  });
const settings = { baseUrl: 'http://127.0.0.1:11434', model: 'small-model', timeoutMs: 1000 };
const modelAnswer = (value: unknown) =>
  new Response(JSON.stringify({ message: { content: JSON.stringify(value) } }));

describe('drawing geometry', () => {
  it('fits a slightly oversize new illustration into the drawing grid as a whole', () => {
    const value = plan();
    value.artwork!.paths[0]!.d = 'M10 10 L130 130 Z';
    const drawing = prepareArt(value, request, 'id')!;
    for (const pair of drawing.strokes[0]!.points.split(' ')) {
      for (const coordinate of pair.split(',').map(Number)) {
        expect(coordinate).toBeGreaterThanOrEqual(0);
        expect(coordinate).toBeLessThanOrEqual(100);
      }
    }
  });
  it('samples curves into coloured editable strokes and separates subpaths', () => {
    const result = pathStrokes(path);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ color: '#123456', fill: '#ff0000', closed: true });
    expect(result[0]!.points.split(' ').length).toBeLessThanOrEqual(80);
    expect(pathStrokes({ ...path, d: 'M1 1 L3 3 Z M5 5 L8 8 Z' })).toHaveLength(2);
  });
  it.each(['<svg onload=evil()>', 'M0 0 L1000 0', 'M0 0 L1e99 1', 'M1 1 m2 2 l3 3', 'M0 0'])(
    'rejects invalid paths: %s',
    (d) => {
      expect(() => pathStrokes({ ...path, d })).toThrow();
    },
  );
  it('edits a target in place and preserves untouched strokes exactly', () => {
    const value = plan();
    value.artwork!.target = 'fox';
    value.artwork!.removeStrokes = [1];
    const drawing = prepareArt(value, { ...request, canvas }, 'new-id');
    expect(drawing).toMatchObject({ replaces: 'fox', strokes: [old, expect.any(Object)] });
    expect(canvas.drawings[0]!.strokes).toHaveLength(2);
    expect(prepareArt(plan(), request, 'new-id')?.replaces).toBeUndefined();
  });
  it('rejects invented targets, unknown indices and overlarge output before modifying anything', () => {
    const value = plan();
    value.artwork!.target = 'missing';
    expect(() => prepareArt(value, { ...request, canvas }, 'id')).toThrow(/target/);
    value.artwork!.target = 'fox';
    value.artwork!.removeStrokes = [99];
    expect(() => prepareArt(value, { ...request, canvas }, 'id')).toThrow(/index/);
    value.artwork!.removeStrokes = [];
    value.artwork!.paths = Array.from({ length: 100 }, () => ({
      ...path,
      d: 'M1 1L3 3Z M5 5L8 8Z',
    }));
    expect(() => prepareArt(value, { ...request, canvas }, 'id')).toThrow(/120/);
  });
  it('resolves selected transform targets and requires a colour for recolouring', () => {
    const value = artPlanSchema.parse({
      text: 'Готово',
      changes: [{ change: 'left', amount: 20 }],
    });
    expect(prepareArt(value, { ...request, canvas }, 'id')).toBeNull();
    expect(value.changes![0]!.target).toBe('fox');
    value.changes![0]!.change = 'recolor';
    expect(() => prepareArt(value, { ...request, canvas }, 'id')).toThrow(/color/);
  });
});

describe('Ollama provider', () => {
  it('reports missing models, a ready model and unavailable inference without pretending to be AI', async () => {
    expect(
      drawingSettings({ OLLAMA_URL: 'http://localhost:11434/', OLLAMA_MODEL: 'custom' }),
    ).toMatchObject({ model: 'custom', baseUrl: 'http://localhost:11434' });
    expect(() => drawingSettings({ OLLAMA_URL: 'file:///tmp' })).toThrow();
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ models: [{ name: 'small-model' }] })));
    expect((await drawingStatus(settings, send)).state).toBe('ready');
    send.mockResolvedValue(new Response(JSON.stringify({ models: [] })));
    expect((await drawingStatus(settings, send)).state).toBe('model-missing');
    send.mockRejectedValue(new Error('offline'));
    expect((await drawingStatus(settings, send)).state).toBe('ollama-offline');
  });
  it('sends actual instructions, bounded history and canvas to structured local generation', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(modelAnswer(plan()));
    const result = await generateArt(
      { ...request, canvas },
      settings,
      new AbortController().signal,
      send,
    );
    expect(result.drawing?.strokes).toHaveLength(1);
    const body = JSON.parse(send.mock.calls[0]![1]!.body as string);
    expect(body).toMatchObject({
      model: 'small-model',
      format: { type: 'object' },
      think: false,
      stream: false,
    });
    expect(JSON.stringify(body.messages)).toContain('Нарисувай лисица');
    expect(JSON.stringify(body.messages)).toContain('fox');
  });
  it('repairs invalid geometry once and never accepts an invalid retry', async () => {
    const invalid = plan();
    invalid.artwork!.paths[0]!.d = 'M0 0L300 0';
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(modelAnswer(invalid))
      .mockResolvedValueOnce(modelAnswer(plan()));
    expect(
      (await generateArt(request, settings, new AbortController().signal, send)).drawing,
    ).not.toBeNull();
    expect(send).toHaveBeenCalledTimes(2);
    send.mockReset().mockImplementation(async () => modelAnswer(invalid));
    await expect(
      generateArt(request, settings, new AbortController().signal, send),
    ).rejects.toThrow(/invalid drawing/);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('drawing HTTP service', () => {
  it('keeps a pending image stream alive and reports the failure stage without request content', async () => {
    let release!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      release = resolve;
    });
    const server = createDrawingServer({
      settings: { provider: 'groq', apiKey: 'test', model: 'test', timeoutMs: 1000 },
      imageSettings: hordeSettings({ HORDE_API_KEY: 'test' }),
      heartbeatMs: 5,
      send: vi.fn<typeof fetch>().mockImplementation(() => pending),
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/assistant`;
    try {
      const response = await fetch(`${base}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...request, rendering: 'image' }),
        signal: AbortSignal.timeout(2000),
      });
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let text = '';
      while (!text.includes(': keep-alive')) {
        const chunk = await reader.read();
        expect(chunk.done).toBe(false);
        text += decoder.decode(chunk.value);
      }
      release(new Response('{}', { status: 429 }));
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) break;
        text += decoder.decode(chunk.value);
      }
      expect(text).toContain('drawing_quota');
      const status = (await (await fetch(`${base}/status`)).json()) as {
        lastFailure: { code: string; phase: string; elapsedMs: number };
      };
      expect(status.lastFailure).toMatchObject({ code: 'drawing_quota', phase: 'planning' });
      expect(status.lastFailure.elapsedMs).toBeGreaterThanOrEqual(0);
      expect(JSON.stringify(status)).not.toContain('Нарисувай');
    } finally {
      release(new Response('{}', { status: 429 }));
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
  it('streams image planning failures as explicit errors without replacing a drawing', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 429 }));
    const server = createDrawingServer({
      settings: { provider: 'groq', apiKey: 'test', model: 'test', timeoutMs: 1000 },
      imageSettings: hordeSettings({ HORDE_API_KEY: 'test' }),
      send,
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const response = await fetch(
        `http://127.0.0.1:${(server.address() as AddressInfo).port}/assistant/chat`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...request, rendering: 'image' }),
        },
      );
      expect(response.status).toBe(200);
      const body = await response.text();
      expect(body).toContain('data-generation-progress');
      expect(body).toContain('"errorText":"drawing_quota"');
      expect(body).not.toContain('data-drawing"');
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
  it('mounts inside Studio without an extra port or fixed origin, keeping other sites blocked', async () => {
    const server = createServer(
      createDrawingHandler({
        settings: { provider: 'gemini', apiKey: '', model: 'test', timeoutMs: 1000 },
        origins: [],
        prefix: '',
        sameOrigin: true,
      }),
    );
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const status = await fetch(`${base}/status`, { headers: { origin: base } });
      expect(status.status).toBe(200);
      expect(await status.json()).toEqual({
        image: 'key-missing',
        provider: 'gemini',
        model: 'test',
        state: 'key-missing',
      });
      const blocked = await fetch(`${base}/status`, {
        headers: { origin: 'https://evil.example' },
      });
      expect(blocked.status).toBe(403);
      const invalid = await fetch(`${base}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: base },
        body: '{}',
      });
      expect(invalid.status).toBe(400);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
  it('validates requests and streams drawing parts compatible with the studio', async () => {
    const server = createDrawingServer({
      settings,
      send: vi.fn<typeof fetch>().mockImplementation(async () => modelAnswer(plan())),
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/assistant`;
    try {
      const blocked = await fetch(`${base}/chat`, {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
      });
      expect(blocked.status).toBe(403);
      const invalid = await fetch(`${base}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      expect(invalid.status).toBe(400);
      const answer = await fetch(`${base}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      });
      expect(answer.headers.get('x-vercel-ai-ui-message-stream')).toBe('v1');
      const stream = await answer.text();
      expect(stream).toContain('data-drawing-start');
      expect(stream).toContain('data-stroke');
      expect(stream).toContain('[DONE]');
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
