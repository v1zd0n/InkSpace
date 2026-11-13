import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';

import {
  editMask,
  generateIllustration,
  hasCutoutAlpha,
  hordeSettings,
  preserveOutsideEdit,
} from './horde.js';
import type { DrawingRequest, GenerationProgress } from './protocol.js';
import { drawingRequestSchema, generationProgressSchema } from './protocol.js';

const request: DrawingRequest = {
  rendering: 'image',
  language: 'bg',
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'Нарисувай куче' }] }],
};
const provider = { provider: 'groq' as const, apiKey: 'groq-test', model: 'test', timeoutMs: 1000 };
const settings = { ...hordeSettings({ HORDE_API_KEY: 'registered-test' }), pollMs: 1 };
const plan = {
  background: 'scene',
  text: 'Рисувам куче.',
  name: 'Куче',
  prompt: 'A beautifully painted golden retriever with detailed fur in warm sunlight.',
  negativePrompt: 'collar, leash, tag',
};
const answer = (value: unknown) => new Response(JSON.stringify(value));
const plannerAnswer = (value: unknown = plan) =>
  answer({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }] });
const solid = (color: string) =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: color } })
    .png()
    .toBuffer();

describe('painted illustrations', () => {
  it('honours a user rectangle over the planner and preserves every outside pixel', async () => {
    const original = await solid('#ff0000');
    const edited = await solid('#0000ff');
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        plannerAnswer({ ...plan, edit: { target: 'invented', region: [0, 0, 100, 100] } }),
      )
      .mockResolvedValueOnce(answer({ id: 'region-edit' }))
      .mockResolvedValueOnce(answer({ done: true }))
      .mockResolvedValueOnce(
        answer({
          shared: false,
          generations: [{ img: edited.toString('base64'), model: 'Deliberate Inpainting' }],
        }),
      );
    const input: DrawingRequest = {
      ...request,
      editRegion: [25, 25, 50, 50],
      canvas: {
        width: 1000,
        height: 600,
        selected: 'cat',
        drawings: [
          {
            id: 'cat',
            name: 'Cat',
            x: 0,
            y: 0,
            width: 64,
            height: 64,
            image: {
              dataUrl: `data:image/png;base64,${original.toString('base64')}`,
              width: 64,
              height: 64,
              prompt: 'a cat',
              model: 'test',
              background: 'scene',
            },
          },
        ],
      },
    };
    const result = await generateIllustration(
      input,
      provider,
      settings,
      new AbortController().signal,
      vi.fn(),
      send,
    );
    expect(result.drawing.replaces).toBe('cat');
    expect(send).toHaveBeenCalledTimes(4); // No vision request can expand the chosen area.
    const pixels = await sharp(Buffer.from(result.drawing.image!.dataUrl.split(',')[1]!, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer();
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        if (x >= 16 && x < 48 && y >= 16 && y < 48) continue;
        expect([...pixels.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4)]).toEqual([
          255, 0, 0, 255,
        ]);
      }
    expect(drawingRequestSchema.safeParse({ ...input, editRegion: [90, 20, 20, 50] }).success).toBe(
      false,
    );
  });
  it('survives a dropped queue check and a temporary result error without restarting the job', async () => {
    const img = (await solid('#aabbcc')).toString('base64');
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(plannerAnswer())
      .mockResolvedValueOnce(answer({ id: 'keep-this-job' }))
      .mockResolvedValueOnce(answer({ done: false, queue_position: -1, wait_time: null }))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(answer({ done: true }))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.error(new TypeError('connection closed while reading'));
            },
          }),
        ),
      )
      .mockResolvedValueOnce(
        answer({ shared: false, generations: [{ img, model: 'Deliberate' }] }),
      );
    const progress: GenerationProgress[] = [];
    const result = await generateIllustration(
      request,
      provider,
      settings,
      new AbortController().signal,
      (part) => progress.push(part),
      send,
      async () => undefined,
    );
    expect(result.drawing.image?.model).toBe('Deliberate');
    expect(progress.every((part) => generationProgressSchema.safeParse(part).success)).toBe(true);
    expect(send.mock.calls.filter(([url]) => String(url).endsWith('/generate/async'))).toHaveLength(
      1,
    );
    expect(send.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);
  });

  it('reports a persistent connection failure explicitly and cancels the same job', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(plannerAnswer())
      .mockResolvedValueOnce(answer({ id: 'failed-job' }))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(answer({}));
    await expect(
      generateIllustration(
        request,
        provider,
        settings,
        new AbortController().signal,
        vi.fn(),
        send,
        async () => undefined,
      ),
    ).rejects.toThrow('drawing_network_error');
    expect(send.mock.calls.at(-1)).toMatchObject([
      'https://aihorde.net/api/v2/generate/status/failed-job',
      { method: 'DELETE' },
    ]);
  });
  it('requests actual alpha removal for isolated subjects and rejects an opaque substitute', async () => {
    const subject = await solid('#aabbcc');
    const cutout = await sharp(subject)
      .ensureAlpha()
      .extend({ top: 16, bottom: 16, left: 16, right: 16, background: '#00000000' })
      .png()
      .toBuffer();
    expect(await hasCutoutAlpha(cutout)).toBe(true);
    expect(await hasCutoutAlpha(await sharp(subject).ensureAlpha().png().toBuffer())).toBe(false);
    for (const bytes of [cutout, subject]) {
      const send = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          plannerAnswer({ text: plan.text, name: plan.name, prompt: plan.prompt }),
        )
        .mockResolvedValueOnce(answer({ id: 'cutout' }))
        .mockResolvedValueOnce(answer({ done: true }))
        .mockResolvedValueOnce(
          answer({
            shared: false,
            generations: [{ img: bytes.toString('base64'), model: 'SDXL' }],
          }),
        );
      const result = generateIllustration(
        request,
        provider,
        settings,
        new AbortController().signal,
        vi.fn(),
        send,
        undefined,
        async () => bytes,
      );
      if (bytes === cutout) {
        const illustration = (await result).drawing.image;
        expect(illustration?.background).toBe('transparent');
        expect(illustration?.sourceDataUrl).toMatch(/^data:image\/png;base64,/);
      } else await expect(result).rejects.toThrow('drawing_transparency_unavailable');
      expect(JSON.parse(send.mock.calls[1]![1]!.body as string)).toMatchObject({
        allow_downgrade: true,
      });
      expect(JSON.parse(send.mock.calls[1]![1]!.body as string).params).not.toHaveProperty(
        'post_processing',
      );
    }
  });

  it('replaces pixels with transparency inside an edit while preserving the outside', async () => {
    const original = await solid('#ff0000');
    const empty = await sharp({
      create: { width: 64, height: 64, channels: 4, background: '#00000000' },
    })
      .png()
      .toBuffer();
    const edited = await sharp(await preserveOutsideEdit(original, empty, [25, 25, 50, 50]))
      .ensureAlpha()
      .raw()
      .toBuffer();
    expect(edited[3]).toBe(255);
    expect(edited[(32 * 64 + 32) * 4 + 3]).toBe(0);
  });
  it('requires an explicit key or anonymous opt-in before submitting anything', async () => {
    const send = vi.fn<typeof fetch>();
    expect(hordeSettings({ HORDE_API_KEY: '0000000000' }).apiKey).toBe('');
    expect(hordeSettings({ HORDE_ALLOW_ANONYMOUS: 'true' })).toMatchObject({
      anonymous: true,
      apiKey: '0000000000',
    });
    await expect(
      generateIllustration(
        request,
        provider,
        hordeSettings({}),
        new AbortController().signal,
        vi.fn(),
        send,
      ),
    ).rejects.toThrow('drawing_image_key_missing');
    expect(send).not.toHaveBeenCalled();
  });

  it('generates a bitmap with private sharing requested and reports queue progress', async () => {
    const image = (await solid('#aabbcc')).toString('base64');
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(plannerAnswer())
      .mockResolvedValueOnce(answer({ id: 'job-1' }))
      .mockResolvedValueOnce(answer({ done: false, queue_position: 3, wait_time: 10 }))
      .mockResolvedValueOnce(answer({ done: true, processing: 1 }))
      .mockResolvedValueOnce(
        answer({ shared: false, generations: [{ img: image, model: 'Deliberate' }] }),
      );
    const progress: GenerationProgress[] = [];
    const result = await generateIllustration(
      request,
      provider,
      settings,
      new AbortController().signal,
      (p) => progress.push(p),
      send,
      async () => undefined,
    );
    expect(result.drawing).toMatchObject({
      name: 'Куче',
      strokes: [],
      image: { width: 64, height: 64, model: 'Deliberate' },
    });
    expect(result.drawing.image?.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(progress).toContainEqual({ phase: 'queued', position: 3, seconds: 10 });
    expect(JSON.parse(send.mock.calls[1]![1]!.body as string)).toMatchObject({
      shared: false,
      r2: false,
      nsfw: false,
      params: { width: 512, height: 512, n: 1 },
    });
    expect(JSON.parse(send.mock.calls[1]![1]!.body as string).prompt).toContain(
      '### collar, leash, tag, low quality',
    );
  });

  it('cancels the remote job when the person stops waiting', async () => {
    const controller = new AbortController();
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(plannerAnswer())
      .mockResolvedValueOnce(answer({ id: 'cancel-me' }))
      .mockResolvedValueOnce(answer({ done: false, processing: 0 }))
      .mockResolvedValueOnce(answer({}));
    await expect(
      generateIllustration(
        request,
        provider,
        settings,
        controller.signal,
        vi.fn(),
        send,
        async () => {
          controller.abort();
          controller.signal.throwIfAborted();
        },
      ),
    ).rejects.toThrow();
    expect(send.mock.calls.at(-1)).toMatchObject([
      'https://aihorde.net/api/v2/generate/status/cancel-me',
      { method: 'DELETE' },
    ]);
  });

  it('rejects unexpected public or censored results rather than changing the canvas', async () => {
    for (const result of [
      { shared: true, generations: [] },
      { shared: false, generations: [{ img: 'YQ==', model: 'test', censored: true }] },
    ]) {
      const send = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(plannerAnswer())
        .mockResolvedValueOnce(answer({ id: 'j' }))
        .mockResolvedValueOnce(answer({ done: true }))
        .mockResolvedValueOnce(answer(result));
      await expect(
        generateIllustration(
          request,
          provider,
          settings,
          new AbortController().signal,
          vi.fn(),
          send,
        ),
      ).rejects.toThrow(/drawing_image_/);
    }
  });

  it('masks a detail and preserves every outside pixel exactly, including alpha', async () => {
    const source = await solid('#ff0000');
    const generated = await solid('#0000ff');
    const mask = await sharp(await editMask(64, 64, [25, 25, 50, 50]))
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect(mask.data[0]).toBe(0);
    expect(mask.data[(32 * 64 + 32) * mask.info.channels]).toBe(255);
    const result = await sharp(await preserveOutsideEdit(source, generated, [25, 25, 50, 50]))
      .ensureAlpha()
      .raw()
      .toBuffer();
    for (let y = 0; y < 64; y++)
      for (let x = 0; x < 64; x++) {
        const pixel = [...result.subarray((y * 64 + x) * 4, (y * 64 + x) * 4 + 4)];
        expect(pixel).toEqual(
          x >= 16 && x < 48 && y >= 16 && y < 48 ? [0, 0, 255, 255] : [255, 0, 0, 255],
        );
      }
  });

  it('uses the selected original image for an inpaint edit, preserving its title and target', async () => {
    const original = (await solid('#ff0000')).toString('base64');
    const edited = (await solid('#0000ff')).toString('base64');
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        plannerAnswer({ ...plan, edit: { target: 'dog', region: [25, 25, 50, 50] } }),
      )
      .mockResolvedValueOnce(plannerAnswer({ cells: ['C3', 'H8'] }))
      .mockResolvedValueOnce(answer({ id: 'edit' }))
      .mockResolvedValueOnce(answer({ done: true }))
      .mockResolvedValueOnce(
        answer({ shared: false, generations: [{ img: edited, model: 'Deliberate Inpainting' }] }),
      );
    const result = await generateIllustration(
      {
        ...request,
        canvas: {
          width: 1000,
          height: 600,
          selected: 'dog',
          drawings: [
            {
              id: 'dog',
              name: 'Оригинално куче',
              x: 0,
              y: 0,
              width: 300,
              height: 300,
              image: {
                dataUrl: `data:image/png;base64,${original}`,
                width: 64,
                height: 64,
                prompt: 'a dog',
                model: 'Deliberate',
              },
            },
          ],
        },
      },
      provider,
      settings,
      new AbortController().signal,
      vi.fn(),
      send,
    );
    expect(result.drawing).toMatchObject({ replaces: 'dog', name: 'Оригинално куче' });
    expect(JSON.parse(send.mock.calls[2]![1]!.body as string)).toMatchObject({
      source_processing: 'inpainting',
      models: ['Deliberate Inpainting'],
    });
    expect(send.mock.calls[1]![1]!.body).toContain('image_url');
    expect(send.mock.calls[0]![1]!.body).toContain('LATEST USER REQUEST');
    expect(JSON.parse(send.mock.calls[0]![1]!.body as string).model).toBe('test');
  });
});
