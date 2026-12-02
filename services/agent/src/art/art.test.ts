import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';

import type { HordeSettings } from '../drawing/horde.js';
import { jobOf, parseArgs } from './cli.js';
import { type ArtJob, hordePayload, kudosCost, runArtJob } from './hordeJob.js';
import { artPrompt, flux, kitIds, kits, sdxl, zImage } from './kits.js';
import { manifestSchema, paintedSize, savedWidth } from './manifest.js';
import { contactSheet, exportPicture } from './sheet.js';

const settings: HordeSettings = {
  apiKey: 'test-key',
  anonymous: false,
  models: [],
  editModel: '',
  waitMs: 60_000,
  pollMs: 1,
  imageSize: 512,
};

const png = (width: number, height: number, alpha = false) =>
  sharp({
    create: {
      width,
      height,
      channels: alpha ? 4 : 3,
      background: alpha ? { r: 200, g: 60, b: 40, alpha: 0.5 } : '#c2352b',
    },
  })
    .png()
    .toBuffer();

describe('the styles of the pictures', () => {
  it('keeps every model within what AI Horde accepts for it', () => {
    // From the Horde model reference: FLUX.1 schnell 3–8 steps, cfg 1–4; Z-Image-Turbo 9 and 1.
    expect(Number(flux.params.steps)).toBeGreaterThanOrEqual(3);
    expect(Number(flux.params.steps)).toBeLessThanOrEqual(8);
    expect(flux.params).toMatchObject({
      cfg_scale: 1,
      sampler_name: 'k_euler',
      scheduler: 'karras',
    });
    expect(zImage.params).toMatchObject({ steps: 9, cfg_scale: 1, scheduler: 'simple' });
    expect(sdxl.transparent).toBe(true);
    expect(flux.negative).toBe(false);
  });

  it('names a medium for every style, and nothing unwanted in it', () => {
    for (const id of kitIds) {
      const kit = kits[id];
      expect(kit.id).toBe(id);
      expect(kit.name.bg && kit.name.en && kit.look).toBeTruthy();
      // A model draws every noun it reads, also after "no": the medium names only what is wanted.
      expect(kit.medium).not.toMatch(/\b(no|without|not)\b/i);
    }
  });

  it('writes a scene with room for the words, and a cut-out as one subject alone', () => {
    const scene = artPrompt({
      kit: 'cartoon',
      kind: 'scene',
      subject: 'A night fair in a small town square',
      palette: 'deep navy, coral red and warm gold',
      space: 'center',
    });
    expect(scene.prompt.startsWith(kits.cartoon.medium)).toBe(true);
    expect(scene.prompt).toContain('A night fair in a small town square.');
    expect(scene.prompt).toContain('Colour palette: deep navy, coral red and warm gold.');
    expect(scene.prompt).toContain('The middle of the picture is calm and open');
    expect(scene.preset).toBe(flux);
    expect(scene.negative).toBeUndefined();
    const cutout = artPrompt({ kit: 'cartoon', kind: 'cutout', subject: 'A friendly barn owl' });
    // An object is painted alone on white, without the place of a scene (its sky, its hills).
    expect(cutout.prompt.startsWith(kits.cartoon.object)).toBe(true);
    expect(cutout.prompt).toContain('One single object alone');
    expect(cutout.prompt).toContain('plain flat white background');
    expect(cutout.preset).toBe(flux);
    for (const id of kitIds)
      expect(kits[id].object).not.toMatch(/\b(sky|horizon|hills|landscape|clouds)\b/i);
  });
});

describe('a request to AI Horde', () => {
  const job = (extra: Partial<ArtJob> = {}): ArtJob => ({
    ...artPrompt({ kit: 'gouache', kind: 'cutout', subject: 'A cat asleep on a stack of books' }),
    width: 1000,
    height: 1030,
    count: 9,
    ...extra,
  });

  it('asks for the size in multiples of 64, a few candidates, and never shares or downgrades them', () => {
    const payload = hordePayload(job({ postProcessing: ['RealESRGAN_x2plus'] }));
    expect(payload.params).toMatchObject({ width: 1024, height: 1024, n: 4 });
    expect(payload.params.post_processing).toEqual(['RealESRGAN_x2plus']);
    expect(payload).toMatchObject({ shared: false, allow_downgrade: true, nsfw: false });
    // A model that reads a negative prompt gets it after "###", and paints on transparency.
    const layered = hordePayload(
      job({ preset: sdxl, negative: 'text, watermark', transparent: true }),
    );
    expect(layered.prompt).toContain(' ### text, watermark');
    expect(layered.params).toMatchObject({ transparent: true });
    expect(payload).not.toHaveProperty('dry_run');
    expect(hordePayload(job(), true)).toMatchObject({ dry_run: true });
  });

  it('paints on transparency only with a model that can', () => {
    const scene = { ...artPrompt({ kit: 'gouache', kind: 'scene', subject: 'A bakery at dawn' }) };
    const payload = hordePayload({
      ...scene,
      width: 1344,
      height: 768,
      count: 1,
      transparent: true,
    });
    expect(payload.params).not.toHaveProperty('transparent');
    expect(payload.prompt).not.toContain(' ### ');
  });

  it('follows the queue, downloads the candidates and leaves out the censored ones', async () => {
    const picture = (await png(96, 64)).toString('base64');
    const progress: string[] = [];
    let checks = 0;
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const address = String(url);
      if (init?.method === 'POST') return Response.json({ id: 'job-1' }, { status: 202 });
      if (address.includes('/generate/check/'))
        return Response.json(
          checks++ === 0
            ? { done: false, processing: 0, queue_position: 3, wait_time: 40 }
            : { done: true },
        );
      return Response.json({
        shared: false,
        generations: [
          { img: picture, model: 'Flux.1-Schnell fp8 (Compact)', seed: '7' },
          { img: picture, model: 'Flux.1-Schnell fp8 (Compact)', censored: true },
        ],
      });
    });
    const results = await runArtJob(job(), settings, {
      send: send as typeof fetch,
      pause: async () => undefined,
      onProgress: (state) => progress.push(state.phase),
    });
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ model: 'Flux.1-Schnell fp8 (Compact)', seed: '7' });
    expect(progress).toEqual(['queued', 'done']);
    expect(send.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  });

  it('follows a job sent before a stop instead of sending it again', async () => {
    const picture = (await png(64, 64)).toString('base64');
    const queued: string[] = [];
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'POST') return Response.json({ id: 'new' }, { status: 202 });
      if (String(url).includes('/generate/check/old')) return Response.json({ done: true });
      return Response.json({ generations: [{ img: picture, model: 'Z-Image-Turbo' }] });
    });
    const results = await runArtJob(job(), settings, {
      send: send as typeof fetch,
      pause: async () => undefined,
      resume: 'old',
      onQueued: (id) => void queued.push(id),
    });
    expect(results).toHaveLength(1);
    expect(send.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    expect(queued).toEqual([]);
  });

  it('asks again after "too many requests", which means no job was made', async () => {
    const picture = (await png(64, 64)).toString('base64');
    let posts = 0;
    const waits: number[] = [];
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'POST')
        return posts++ < 2
          ? new Response('{}', { status: 429, headers: { 'retry-after': '3' } })
          : Response.json({ id: 'job-3' }, { status: 202 });
      if (String(url).includes('/generate/check/')) return Response.json({ done: true });
      return Response.json({
        generations: [{ img: picture, model: 'Flux.1-Schnell fp8 (Compact)' }],
      });
    });
    const results = await runArtJob(job(), settings, {
      send: send as typeof fetch,
      pause: async (ms) => void waits.push(ms),
    });
    expect(results).toHaveLength(1);
    expect(posts).toBe(3);
    expect(waits).toEqual([3000, 3000]);
  });

  it('keeps its place in the queue while the connection is lost, but not for ever', async () => {
    const picture = (await png(64, 64)).toString('base64');
    let asks = 0;
    const waits: number[] = [];
    const answering = (lostAsks: number) =>
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        if (init?.method === 'POST') return Response.json({ id: 'job-4' }, { status: 202 });
        if (init?.method === 'DELETE') return Response.json({});
        if (String(url).includes('/generate/check/')) {
          if (asks++ < lostAsks) throw new TypeError('fetch failed');
          return Response.json({ done: true });
        }
        return Response.json({ generations: [{ img: picture, model: 'm' }] });
      }) as unknown as typeof fetch;
    const pause = async (ms: number) => void waits.push(ms);
    // Each reading tries three times by itself; four readings are lost here.
    expect(await runArtJob(job(), settings, { send: answering(12), pause })).toHaveLength(1);
    expect(waits.filter((ms) => ms === 15_000)).toHaveLength(4);
    asks = 0;
    await expect(runArtJob(job(), settings, { send: answering(Infinity), pause })).rejects.toThrow(
      'drawing_network_error',
    );
  });

  it('withdraws a job that fails, so no kudos go to pictures nobody waits for', async () => {
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'POST') return Response.json({ id: 'job-2' }, { status: 202 });
      if (init?.method === 'DELETE') return Response.json({});
      return Response.json({ done: false, faulted: true });
    });
    await expect(
      runArtJob(job(), settings, { send: send as typeof fetch, pause: async () => undefined }),
    ).rejects.toThrow('drawing_image_unavailable');
    expect(send.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(true);
  });

  it('tells the cost in kudos without painting, and needs a key', async () => {
    const send = vi.fn(async () => Response.json({ kudos: 42 }));
    expect(await kudosCost(job(), settings, send as typeof fetch)).toBe(42);
    const [, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ dry_run: true });
    await expect(kudosCost(job(), { ...settings, apiKey: '' })).rejects.toThrow(
      'drawing_image_key_missing',
    );
  });
});

describe('a manifest of pictures', () => {
  const manifest = {
    name: 'template-worlds',
    out: 'apps/studio/src/wizard/templates/art',
    images: [
      { id: 'event-scene', kit: 'cartoon', kind: 'scene', subject: 'A night fair in a square' },
      {
        id: 'event-owl',
        kit: 'cartoon',
        kind: 'cutout',
        subject: 'A friendly barn owl',
        width: 600,
      },
    ],
  };

  it('reads the pictures with their defaults', () => {
    const parsed = manifestSchema.parse(manifest);
    expect(parsed.images[0]).toMatchObject({ candidates: 3 });
    expect(paintedSize(parsed.images[0]!)).toEqual({ width: 1344, height: 768 });
    expect(paintedSize(parsed.images[1]!)).toEqual({ width: 1024, height: 1024 });
    expect(savedWidth(parsed.images[0]!)).toBe(1920);
    expect(savedWidth(parsed.images[1]!)).toBe(600);
  });

  it('refuses two pictures with one id, and places outside the repository', () => {
    expect(
      manifestSchema.safeParse({ ...manifest, images: [manifest.images[0], manifest.images[0]] })
        .success,
    ).toBe(false);
    expect(manifestSchema.safeParse({ ...manifest, out: '../elsewhere' }).success).toBe(false);
    expect(manifestSchema.safeParse({ ...manifest, out: '/etc' }).success).toBe(false);
  });

  it('makes a scene a wide picture (upscaled on AI Horde only when asked), and a cut-out a transparent one', () => {
    const [scene, owl] = manifestSchema.parse(manifest).images;
    expect(jobOf(scene!)).toMatchObject({ width: 1344, height: 768 });
    expect(jobOf(scene!)).not.toHaveProperty('postProcessing');
    expect(jobOf({ ...scene!, upscale: true })).toMatchObject({
      postProcessing: ['RealESRGAN_x2plus'],
    });
    expect(jobOf(owl!)).toMatchObject({ width: 1024, height: 1024, transparent: true });
    expect(jobOf(owl!)).not.toHaveProperty('postProcessing');
  });
});

describe('the art command', () => {
  it('reads a manifest, a dry run, a few ids and the chosen candidates', () => {
    expect(parseArgs(['a.json', '--dry-run', '--only', 'x,y'])).toEqual({
      manifest: 'a.json',
      dryRun: true,
      only: ['x', 'y'],
      picks: [],
      parallel: 3,
    });
    expect(parseArgs(['a.json', '--parallel', '5']).parallel).toBe(5);
    expect(() => parseArgs(['a.json', '--parallel', '20'])).toThrow('--parallel takes');
    expect(parseArgs(['a.json', '--parallel', '16']).parallel).toBe(16);
    expect(parseArgs(['a.json', '--pick', 'event-scene=2']).picks).toEqual([
      { id: 'event-scene', candidate: 2 },
    ]);
    expect(() => parseArgs(['--pick', 'x'])).toThrow('--pick takes id=number');
    expect(() => parseArgs([])).toThrow('Name a manifest');
  });
});

describe('the sheet of candidates and the chosen picture', () => {
  it('puts the candidates side by side, two to a row', async () => {
    const sheet = await contactSheet(
      [await png(400, 300), await png(300, 300, true), await png(200, 200)],
      200,
    );
    const meta = await sharp(sheet).metadata();
    expect(meta).toMatchObject({ width: 2 * 200 + 3 * 16, height: 2 * 200 + 3 * 16 });
  });

  it('saves a scene as a WebP no wider than asked, and keeps the transparency of a cut-out', async () => {
    const scene = await sharp(
      await exportPicture(await png(2688, 1536), { width: 1920, kind: 'scene' }),
    ).metadata();
    expect(scene).toMatchObject({ format: 'webp', width: 1920, height: 1097 });
    const small = await sharp(
      await exportPicture(await png(300, 300), { width: 720, kind: 'scene' }),
    ).metadata();
    // A smaller painting is enlarged to fill the screen; a cut-out never is.
    expect(small.width).toBe(720);
    const cutout = await sharp(
      await exportPicture(await png(1024, 1024, true), { width: 720, kind: 'cutout' }),
    ).metadata();
    expect(cutout).toMatchObject({ format: 'webp', width: 720, hasAlpha: true });
  });
});
