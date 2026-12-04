import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetQueues } from '../art/brush.js';
import type { ArtResult } from '../art/hordeJob.js';
import { createDrawingServer } from '../drawing/http.js';
import type { HordeSettings } from '../drawing/horde.js';
import {
  adaptSubject,
  checkPrompt,
  creatureOf,
  judged,
  onePiece,
  paintSlot,
  type SiteArtRequest,
} from './paintSlot.js';

const horde: HordeSettings = {
  apiKey: 'test-key',
  anonymous: false,
  models: [],
  editModel: '',
  waitMs: 60_000,
  pollMs: 1,
  imageSize: 512,
};

/** A small painting: a red sun over a green hill, on a light sky. */
const painting = (width = 1344, height = 768) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fde3c4"/><circle cx="${width * 0.7}" cy="${height * 0.35}" r="${height * 0.15}" fill="#d9483b"/><path d="M0 ${height * 0.7} Q ${width / 2} ${height * 0.45} ${width} ${height * 0.7} V ${height} H 0 Z" fill="#2f6b3a"/></svg>`,
    ),
  )
    .png()
    .toBuffer();

const request: SiteArtRequest = {
  slot: 'scene',
  kind: 'scene',
  kit: 'cartoon',
  subject: 'A night fair in a small town square',
  palette: 'navy and gold',
  space: 'center',
};

describe('painting one picture of a site', () => {
  it('keeps the first candidate the check accepts, as WebP with its sketch lines', async () => {
    const [first, second] = [await painting(), await painting()];
    const run = vi.fn(async (): Promise<ArtResult[]> => [
      { bytes: first, model: 'Flux.1-Schnell fp8 (Compact)' },
      { bytes: second, model: 'Flux.1-Schnell fp8 (Compact)', seed: '2' },
    ]);
    const check = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, issues: ['letters in the picture'] })
      .mockResolvedValueOnce({ ok: true, issues: [] });
    const art = await paintSlot(request, horde, {
      signal: new AbortController().signal,
      check,
      run,
      queues: async () => new Map(),
    });
    expect(check).toHaveBeenCalledTimes(2);
    expect(art.slot).toBe('scene');
    expect(art.image.dataUrl.startsWith('data:image/webp;base64,')).toBe(true);
    expect(art.image.width).toBe(1920);
    expect(art.strokes.length).toBeGreaterThan(0);
    // Two candidates, painted wide, in the style of the site.
    const [job] = run.mock.calls[0] as unknown as [
      { width: number; count: number; prompt: string },
    ];
    expect(job).toMatchObject({ width: 1344, count: 2 });
    expect(job.prompt).toContain('A night fair in a small town square');
  });

  it('shows no picture when none passes: the place stays empty instead', async () => {
    const run = vi.fn(async (): Promise<ArtResult[]> => [{ bytes: await painting(), model: 'x' }]);
    const check = vi.fn().mockResolvedValue({ ok: false, issues: ['a melted face'] });
    await expect(
      paintSlot(request, horde, {
        signal: new AbortController().signal,
        check,
        run,
        queues: async () => new Map(),
      }),
    ).rejects.toThrow('drawing_quality_rejected');
  });

  it('ends a generated opening scene when the provider estimates a long queue', async () => {
    const run: typeof import('../art/hordeJob.js').runArtJob = async (_job, _settings, options) => {
      expect(options?.waitMs).toBe(180_000);
      options?.onProgress?.({ phase: 'queued', position: 625, seconds: 540 });
      throw new Error('Queue should have ended');
    };
    const check = vi.fn();
    await expect(
      paintSlot(request, horde, {
        signal: new AbortController().signal,
        check,
        run,
        queues: async () => new Map(),
      }),
    ).rejects.toThrow('drawing_image_timeout');
    expect(check).not.toHaveBeenCalled();
  });
});

describe('the check of a painted picture', () => {
  const none = { letters: false, anatomy: false, panels: false, photo: false, wrongSubject: false };

  it('refuses a picture only for a clear defect, never for a missing detail or another mood', () => {
    expect(judged({ defects: none, issues: ['missing wrench', 'missing warm light'] })).toEqual({
      ok: true,
      issues: [],
    });
    expect(judged({ defects: { ...none, letters: true }, issues: ['text on the frame'] })).toEqual({
      ok: false,
      issues: ['letters', 'text on the frame'],
    });
  });

  it('counts whether a cut-out is one piece itself, instead of asking the model', async () => {
    const cutout = (shapes: string) =>
      sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">${shapes}</svg>`,
        ),
      )
        .png()
        .toBuffer();
    expect(await onePiece(await cutout('<circle cx="200" cy="200" r="120" fill="#e8873a"/>'))).toBe(
      true,
    );
    // A cat with a small loose chain link beside it.
    expect(
      await onePiece(
        await cutout(
          '<circle cx="180" cy="200" r="120" fill="#e8873a"/><rect x="340" y="190" width="14" height="30" fill="#555"/>',
        ),
      ),
    ).toBe(true);
    // Two figures side by side: several panels.
    expect(
      await onePiece(
        await cutout(
          '<circle cx="100" cy="200" r="80" fill="#e8873a"/><circle cx="300" cy="200" r="80" fill="#e8873a"/>',
        ),
      ),
    ).toBe(false);
    expect(
      judged({ defects: { ...none, panels: true }, issues: ['several panels'] }, 'cutout'),
    ).toEqual({ ok: true, issues: [] });
    expect(judged({ defects: { ...none, panels: true }, issues: [] }, 'scene').ok).toBe(false);
  });

  it('tells the checker that a cut-out stands alone on white', () => {
    expect(checkPrompt({ ...request, kind: 'cutout' })).toContain(
      'The white around it is not a panel',
    );
    expect(checkPrompt(request)).not.toContain('cut-out');
    expect(checkPrompt(request)).toContain('is NOT wrongSubject');
  });
});

describe('a ready-made picture painted again for one site', () => {
  const groq = {
    provider: 'groq' as const,
    apiKey: 'groq-key',
    model: 'openai/gpt-oss-120b',
    timeoutMs: 1000,
  };
  const forSite: SiteArtRequest = {
    ...request,
    kind: 'scene',
    subject: 'A quiet cobbled street with a small shop full of bread and flowers.',
    adapt: { name: 'Колелото', about: 'Поправяме велосипеди в Пловдив.' },
  };
  const answers = (...subjects: string[]) => {
    const asked: string[] = [];
    const send = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      asked.push(String(init?.body));
      return Response.json({
        choices: [
          {
            message: { content: JSON.stringify({ subject: subjects[asked.length - 1] }) },
            finish_reason: 'stop',
          },
        ],
      });
    });
    return { send: send as unknown as typeof fetch, asked };
  };

  it('writes the subject for the site, keeping the rest of the request', async () => {
    const { send, asked } = answers(
      'A quiet cobbled street with a small bicycle workshop, wheels hanging in its window.',
    );
    const adapted = await adaptSubject(forSite, groq, new AbortController().signal, send);
    expect(adapted).toMatchObject({ kind: 'scene', kit: 'cartoon', space: 'center' });
    expect(adapted.subject).toContain('bicycle workshop');
    expect(asked[0]).toContain('Поправяме велосипеди');
    expect(asked[0]).toContain('bread and flowers');
  });

  it('asks again when the subject names something painted as letters, then gives up', async () => {
    const twice = answers(
      'A street with a shop sign saying BIKES.',
      'A street with a small workshop, a bicycle by its door.',
    );
    const adapted = await adaptSubject(forSite, groq, new AbortController().signal, twice.send);
    expect(adapted.subject).toBe('A street with a small workshop, a bicycle by its door.');
    expect(twice.asked[1]).toContain('it names \\"sign\\"');

    const never = answers('A big poster of a bike.', 'A logo on the wall.');
    await expect(
      adaptSubject(forSite, groq, new AbortController().signal, never.send),
    ).rejects.toThrow('drawing_invalid_art');
  });

  it("keeps a character the same animal: only what is around it becomes the site's", async () => {
    const cat: SiteArtRequest = {
      ...forSite,
      slot: 'character',
      kind: 'cutout',
      subject: 'A ginger cat sitting upright, its tail curled around its paws.',
    };
    const twice = answers(
      'A polished bicycle stands upright, its rear wheel curled like a tail.',
      'A ginger cat sitting upright beside a small wrench, its tail curled around its paws.',
    );
    const adapted = await adaptSubject(cat, groq, new AbortController().signal, twice.send);
    expect(adapted.subject).toContain('ginger cat');
    expect(twice.asked[0]).toContain('The character stays a cat');
    expect(twice.asked[1]).toContain('the character must stay a cat');
    expect(creatureOf('An owl usher with a ticket')).toBe('owl');
    expect(creatureOf('A basket of vegetables')).toBeNull();
  });

  it('leaves a picture that is not painted again as it is, and needs the text model for one that is', async () => {
    const { send, asked } = answers('unused');
    expect(await adaptSubject(request, groq, new AbortController().signal, send)).toBe(request);
    expect(asked).toEqual([]);
    await expect(
      adaptSubject(forSite, { ...groq, apiKey: '' }, new AbortController().signal, send),
    ).rejects.toThrow('assistant_unavailable');
  });
});

describe('the agent server and sites', { timeout: 30_000 }, () => {
  beforeEach(() => forgetQueues());

  async function serve(send: typeof fetch) {
    const server = createDrawingServer({
      settings: {
        provider: 'groq',
        apiKey: 'groq-key',
        model: 'openai/gpt-oss-120b',
        timeoutMs: 1000,
      },
      imageSettings: horde,
      send,
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/assistant`;
    const close = async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    };
    return { base, close };
  }

  /** Starts a picture as a job and asks about it until it is no longer waiting. */
  async function paintAsJob(base: string, body: unknown) {
    const started = await fetch(`${base}/art`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(started.status).toBe(202);
    const { id } = (await started.json()) as { id: string };
    const seen: unknown[] = [];
    // A busy computer (CI) paints slowly: the picture has time, not a number of tries.
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const answer = (await (await fetch(`${base}/art/${id}`)).json()) as {
        state: string;
        progress?: unknown;
        art?: { image: { dataUrl: string }; strokes: unknown[] };
      };
      if (answer.state !== 'waiting') return { answer, seen };
      seen.push(answer.progress);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('the picture never came');
  }

  const groqAnswer = (value: unknown) =>
    Response.json({
      choices: [{ message: { content: JSON.stringify(value) }, finish_reason: 'stop' }],
    });

  it('asks the questions of a site in conversation, as their own part', async () => {
    const send = vi.fn(async () =>
      groqAnswer({
        ready: false,
        brief: { name: 'Панаир', kind: 'събитие' },
        questions: [{ id: 'kade', text: 'Къде ще е?', options: ['В Капана', 'На площада'] }],
      }),
    );
    const { base, close } = await serve(send as unknown as typeof fetch);
    try {
      const answer = await fetch(`${base}/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          language: 'bg',
          site: true,
          messages: [{ role: 'user', parts: [{ type: 'text', text: 'Сайт за панаир' }] }],
        }),
      });
      const stream = await answer.text();
      expect(stream).toContain('data-site-progress');
      expect(stream).toContain('"type":"data-site-questions"');
      expect(stream).toContain('Къде ще е?');
      expect(stream).toContain('[DONE]');
    } finally {
      await close();
    }
  });

  it('paints a picture of a site on its own route, with the sketch lines', async () => {
    const picture = (await painting(320, 192)).toString('base64');
    let checks = 0;
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const address = String(url);
      if (address.includes('api.groq.com')) return groqAnswer({ ok: true, issues: [] });
      if (init?.method === 'POST') return Response.json({ id: 'art-1' }, { status: 202 });
      if (address.includes('/generate/check/'))
        return Response.json(checks++ ? { done: true } : { done: false, queue_position: 4 });
      return Response.json({
        generations: [{ img: picture, model: 'Flux.1-Schnell fp8 (Compact)' }],
      });
    });
    const { base, close } = await serve(send as unknown as typeof fetch);
    try {
      const refused = await fetch(`${base}/art`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ slot: 'scene' }),
      });
      expect(refused.status).toBe(400);
      const { answer, seen } = await paintAsJob(base, request);
      expect(seen.length).toBeGreaterThan(0);
      expect(answer.state).toBe('done');
      expect(answer.art!.image.dataUrl.startsWith('data:image/webp;base64,')).toBe(true);
      expect(answer.art!.strokes.length).toBeGreaterThan(0);
      // A finished picture is given once; an unknown job is not there.
      expect((await fetch(`${base}/art/no-such-job`)).status).toBe(404);
    } finally {
      await close();
    }
  });

  it('paints up to four pictures at once, keeps a finished one for a lost answer, and refuses a fifth', async () => {
    const picture = (await painting(320, 192)).toString('base64');
    let finished = false;
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const address = String(url);
      if (address.includes('api.groq.com')) return groqAnswer({ ok: true, issues: [] });
      if (init?.method === 'POST') return Response.json({ id: 'art' }, { status: 202 });
      if (address.includes('/generate/check/'))
        return Response.json(finished ? { done: true } : { done: false, queue_position: 4 });
      return Response.json({ generations: [{ img: picture, model: 'm' }] });
    });
    const { base, close } = await serve(send as unknown as typeof fetch);
    const start = () =>
      fetch(`${base}/art`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      });
    try {
      const started = await Promise.all([start(), start(), start(), start()]);
      expect(started.map((answer) => answer.status)).toEqual([202, 202, 202, 202]);
      expect((await start()).status).toBe(429);
      const { id } = (await started[0]!.json()) as { id: string };
      const ask = async () =>
        (await (await fetch(`${base}/art/${id}`)).json()) as {
          state: string;
          progress?: { brush?: string };
        };
      await vi.waitFor(async () => expect((await ask()).progress?.brush).toBe('flux'), 5000);
      finished = true;
      await vi.waitFor(async () => expect((await ask()).state).toBe('done'), 20_000);
      expect((await ask()).state).toBe('done');
      for (const answer of started.slice(1)) {
        const other = (await answer.json()) as { id: string };
        await fetch(`${base}/art/${other.id}`, { method: 'DELETE' });
      }
    } finally {
      await close();
    }
  });

  it('writes a ready-made picture for the site first, when it is painted again for one', async () => {
    const picture = (await painting(320, 192)).toString('base64');
    const prompts: string[] = [];
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const address = String(url);
      if (address.includes('api.groq.com'))
        return String(init?.body).includes('art director of a website')
          ? groqAnswer({ subject: 'A night fair of bicycles on a small town square.' })
          : groqAnswer({ ok: true, issues: [] });
      if (init?.method === 'POST') {
        prompts.push(String(init.body));
        return Response.json({ id: 'art-2' }, { status: 202 });
      }
      if (address.includes('/generate/check/')) return Response.json({ done: true });
      return Response.json({
        generations: [{ img: picture, model: 'Flux.1-Schnell fp8 (Compact)' }],
      });
    });
    const { base, close } = await serve(send as unknown as typeof fetch);
    try {
      const { answer } = await paintAsJob(base, {
        ...request,
        adapt: { name: 'Колелото', about: 'Велосипеден панаир' },
      });
      expect(answer.state).toBe('done');
      expect(prompts.join()).toContain('A night fair of bicycles');
    } finally {
      await close();
    }
  });
});
