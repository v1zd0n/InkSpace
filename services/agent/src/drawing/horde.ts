import { setTimeout as sleep } from 'node:timers/promises';
import sharp from 'sharp';
import { z } from 'zod';

import { type DrawingPart, type DrawingRequest, type GenerationProgress } from './protocol.js';
import { planIllustration } from './imagePlanner.js';
import { removeBackground } from './background.js';
import { DrawingProviderError, type ProviderSettings } from './provider.js';

export interface HordeSettings {
  apiKey: string;
  anonymous: boolean;
  models: string[];
  editModel: string;
  waitMs: number;
  pollMs: number;
  imageSize: number;
}
export function hordeSettings(env: NodeJS.ProcessEnv = process.env): HordeSettings {
  const rawKey = env.HORDE_API_KEY?.trim() ?? '';
  const key = rawKey === '0000000000' ? '' : rawKey;
  const anonymous = !key && env.HORDE_ALLOW_ANONYMOUS === 'true';
  return {
    apiKey: key || (anonymous ? '0000000000' : ''),
    anonymous,
    models: (env.HORDE_MODELS ?? 'Deliberate,Deliberate 3.0,Dreamshaper')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
    editModel: env.HORDE_EDIT_MODEL ?? 'Deliberate Inpainting',
    waitMs: 900_000,
    pollMs: 5000,
    imageSize: ['512', '768', '1024'].includes(env.HORDE_IMAGE_SIZE ?? '')
      ? Number(env.HORDE_IMAGE_SIZE)
      : 512,
  };
}

const base = 'https://aihorde.net/api/v2';
/** The AI Horde API, for the other clients of it (the art of the sites, src/art). */
export const hordeBase = base;

/** Retry only reads of the same job; never submit a duplicate image on a lost connection. */
export async function readJob(
  path: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  send: typeof fetch,
  pause: (ms: number, signal: AbortSignal) => Promise<unknown>,
): Promise<unknown> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    signal.throwIfAborted();
    let response: Response;
    try {
      response = await send(`${base}${path}`, {
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
      });
    } catch {
      signal.throwIfAborted();
      if (attempt === 2) throw new DrawingProviderError('drawing_network_error', 503);
      await pause(1000 * (attempt + 1), signal);
      continue;
    }
    if (response.ok) {
      try {
        return await response.json();
      } catch (error) {
        signal.throwIfAborted();
        if (attempt === 2)
          throw new DrawingProviderError(
            error instanceof SyntaxError ? 'drawing_image_unavailable' : 'drawing_network_error',
            503,
          );
        await pause(1000 * (attempt + 1), signal);
        continue;
      }
    }
    if ((response.status !== 429 && response.status < 500) || attempt === 2) {
      throw new DrawingProviderError(
        response.status === 429 ? 'drawing_quota' : 'drawing_image_unavailable',
        response.status === 429 ? 429 : 503,
      );
    }
    const retry = Number(response.headers.get('retry-after'));
    // Respect a provider's backoff without exceeding the request's overall deadline.
    if (retry > 60)
      throw new DrawingProviderError(
        response.status === 429 ? 'drawing_quota' : 'drawing_image_unavailable',
        response.status === 429 ? 429 : 503,
      );
    await pause(Number.isFinite(retry) && retry > 0 ? retry * 1000 : 1000 * (attempt + 1), signal);
  }
  throw new DrawingProviderError('drawing_network_error', 503);
}

const negative =
  'low quality, blurry, deformed anatomy, extra limbs, duplicate legs, fused paws, missing limbs, extra heads, distorted face, asymmetrical eyes, plastic texture, glossy airbrush, oversaturated, ugly, text, watermark, logo, diagram, icon, flat vector, clipart, geometric shapes, cropped, cut off, close-up, out of frame, collage, multiple panels, contact sheet';
export const resultSchema = z.object({
  shared: z.boolean().optional(),
  generations: z.array(
    z.object({
      img: z.string().max(12_000_000),
      model: z.string(),
      censored: z.boolean().optional(),
      seed: z.string().optional(),
    }),
  ),
});

/** Reject painted white or checkerboard backgrounds masquerading as transparent PNGs. */
export async function hasCutoutAlpha(bytes: Buffer): Promise<boolean> {
  if (!(await sharp(bytes).metadata()).hasAlpha) return false;
  const alpha = await sharp(bytes).extractChannel('alpha').raw().toBuffer();
  let clear = 0,
    solid = 0;
  for (const value of alpha) {
    if (value < 16) clear += 1;
    if (value > 220) solid += 1;
  }
  return clear >= alpha.length * 0.01 && solid >= alpha.length * 0.01;
}

function editBounds(width: number, height: number, region: readonly number[]) {
  const [x, y, w, h] = region;
  const left = Math.max(0, Math.floor((x! * width) / 100));
  const top = Math.max(0, Math.floor((y! * height) / 100));
  return {
    left,
    top,
    width: Math.min(width - left, Math.max(1, Math.ceil((w! * width) / 100))),
    height: Math.min(height - top, Math.max(1, Math.ceil((h! * height) / 100))),
  };
}

/** A binary mask for a bounded edit. White is regenerated, black is preserved. */
export async function editMask(
  width: number,
  height: number,
  region: readonly number[],
): Promise<Buffer> {
  const { left, top, width: rw, height: rh } = editBounds(width, height, region);
  const patch = await sharp({
    create: { width: rw, height: rh, channels: 3, background: '#ffffff' },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width, height, channels: 3, background: '#000000' } })
    .composite([{ input: patch, left, top }])
    .png()
    .toBuffer();
}

/** Composite only the masked region over the original, so pixels outside it stay unchanged. */
export async function preserveOutsideEdit(
  source: Buffer,
  generated: Buffer,
  region: readonly number[],
): Promise<Buffer> {
  const original = await sharp(source, { limitInputPixels: 2048 * 2048 })
    .toColourspace('srgb')
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = original.info;
  const bounds = editBounds(width, height, region);
  const patch = await sharp(generated, { limitInputPixels: 2048 * 2048 })
    .resize(width, height)
    .extract(bounds)
    .ensureAlpha()
    .raw()
    .toBuffer();
  for (let row = 0; row < bounds.height; row += 1) {
    const start = row * bounds.width * 4;
    patch.copy(
      original.data,
      ((bounds.top + row) * width + bounds.left) * 4,
      start,
      start + bounds.width * 4,
    );
  }
  return sharp(original.data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
}

/** Free distributed image generation. Anonymous public sharing is explicit opt-in only. */
export async function generateIllustration(
  request: DrawingRequest,
  provider: ProviderSettings,
  settings: HordeSettings,
  signal: AbortSignal,
  onProgress: (progress: GenerationProgress) => void,
  send = fetch,
  pause: (ms: number, signal: AbortSignal) => Promise<unknown> = (ms, abort) =>
    sleep(ms, undefined, { signal: abort }),
  cutout: typeof removeBackground = removeBackground,
  feedback: readonly string[] = [],
): Promise<{ text: string; drawing: DrawingPart; changes: [] }> {
  if (!settings.apiKey) throw new DrawingProviderError('drawing_image_key_missing', 503);
  onProgress({ phase: 'planning' });
  const plan = await planIllustration(request, provider, signal, send, feedback);
  const source = plan.edit
    ? request.canvas?.drawings.find((drawing) => drawing.id === plan.edit!.target)?.image
    : undefined;
  const sourceBytes = source ? Buffer.from(source.dataUrl.split(',')[1]!, 'base64') : undefined;
  const headers = {
    apikey: settings.apiKey,
    'content-type': 'application/json',
    'Client-Agent': 'SketchSiteBuilder:0.1:https://github.com/v1zd0n/sketch-site-builder',
  };
  const size = source ? 512 : settings.imageSize;
  const transparent = plan.background === 'transparent';
  const payload = {
    prompt: `${plan.prompt}${transparent ? ', isolated subject, plain white background, full subject visible, generous clear margin' : ''} ### ${plan.negativePrompt ? `${plan.negativePrompt}, ` : ''}${negative}${transparent ? ', scenery, landscape, grass, sky, floor, cast shadow, drop shadow, checkerboard, background pattern, decorative border' : ''}`,
    models: source ? [settings.editModel] : settings.models,
    params: {
      width: size,
      height: size,
      steps: 30,
      n: 1,
      sampler_name: 'k_dpmpp_2m',
      cfg_scale: 6,
      ...(source ? { denoising_strength: 0.8 } : {}),
    },
    nsfw: false,
    censor_nsfw: true,
    trusted_workers: true,
    slow_workers: true,
    r2: false,
    shared: false,
    allow_downgrade: true,
    ...(sourceBytes && plan.edit
      ? {
          source_image: (
            await sharp(sourceBytes)
              .resize(size, size)
              .flatten({ background: '#ffffff' })
              .webp({ lossless: true })
              .toBuffer()
          ).toString('base64'),
          source_mask: (
            await sharp(await editMask(size, size, plan.edit.region))
              .webp({ lossless: true })
              .toBuffer()
          ).toString('base64'),
          source_processing: 'inpainting',
        }
      : {}),
  };
  const queued = await send(`${base}/generate/async`, {
    method: 'POST',
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
    body: JSON.stringify(payload),
  });
  if (!queued.ok)
    throw new DrawingProviderError(
      queued.status === 429 ? 'drawing_quota' : 'drawing_image_unavailable',
      queued.status === 429 ? 429 : 503,
    );
  const { id } = z.object({ id: z.string().min(1) }).parse(await queued.json());
  const deadline = Date.now() + settings.waitMs;
  let completed = false;
  try {
    while (Date.now() < deadline) {
      signal.throwIfAborted();
      const check = await readJob(
        `/generate/check/${encodeURIComponent(id)}`,
        headers,
        signal,
        send,
        pause,
      );
      const state = z
        .object({
          done: z.boolean(),
          faulted: z.boolean().optional(),
          processing: z.number().nullish(),
          queue_position: z.number().nullish(),
          wait_time: z.number().nullish(),
          is_possible: z.boolean().optional(),
        })
        .parse(check);
      if (state.faulted || state.is_possible === false)
        throw new DrawingProviderError('drawing_image_unavailable', 503);
      onProgress({
        phase: (state.processing ?? 0) > 0 ? 'painting' : 'queued',
        ...(state.queue_position != null && state.queue_position >= 0
          ? { position: Math.floor(state.queue_position) }
          : {}),
        ...(state.wait_time != null && state.wait_time >= 0 ? { seconds: state.wait_time } : {}),
      });
      if (state.done) {
        completed = true;
        break;
      }
      await pause(settings.pollMs, signal);
    }
    if (!completed) throw new DrawingProviderError('drawing_image_timeout', 503);
    const result = await readJob(
      `/generate/status/${encodeURIComponent(id)}`,
      headers,
      signal,
      send,
      pause,
    );
    const data = resultSchema.parse(result);
    if (data.shared && !settings.anonymous)
      throw new DrawingProviderError('drawing_image_privacy', 503);
    const image = data.generations[0];
    if (!image || image.censored || !/^[A-Za-z0-9+/=]+$/.test(image.img))
      throw new DrawingProviderError('drawing_image_unavailable', 503);
    let bytes: Buffer = Buffer.from(image.img, 'base64');
    const meta = await sharp(bytes, { limitInputPixels: 2048 * 2048 }).metadata();
    if (
      !meta.width ||
      !meta.height ||
      meta.width < 64 ||
      meta.height < 64 ||
      meta.width > 2048 ||
      meta.height > 2048
    )
      throw new DrawingProviderError('drawing_invalid_art', 502);
    const original = !plan.edit && transparent ? await sharp(bytes).png().toBuffer() : undefined;
    if (transparent) {
      if (!(await hasCutoutAlpha(bytes))) {
        onProgress({ phase: 'cutout' });
        try {
          bytes = await cutout(bytes, signal);
        } catch {
          signal.throwIfAborted();
          throw new DrawingProviderError('drawing_transparency_unavailable', 503);
        }
      }
      if (!(await hasCutoutAlpha(bytes)))
        throw new DrawingProviderError('drawing_transparency_unavailable', 503);
    }
    bytes =
      sourceBytes && plan.edit
        ? await preserveOutsideEdit(sourceBytes, bytes, plan.edit.region)
        : await sharp(bytes).png().toBuffer();
    if (bytes.byteLength > 4_000_000) throw new DrawingProviderError('drawing_invalid_art', 502);
    const dimensions = await sharp(bytes).metadata();
    return {
      text: plan.text,
      changes: [],
      drawing: {
        id: `image-${crypto.randomUUID()}`,
        name: plan.name,
        style: { kind: 'illustration' },
        size: 0.7,
        strokes: [],
        ...(plan.edit ? { replaces: plan.edit.target } : {}),
        image: {
          dataUrl: `data:image/png;base64,${bytes.toString('base64')}`,
          ...(original && original.byteLength <= 4_000_000
            ? { sourceDataUrl: `data:image/png;base64,${original.toString('base64')}` }
            : {}),
          width: dimensions.width!,
          height: dimensions.height!,
          model: image.model,
          prompt: plan.prompt,
          background: plan.background,
        },
      },
    };
  } finally {
    if (!completed)
      await send(`${base}/generate/status/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
        signal: AbortSignal.timeout(5000),
      }).catch(() => undefined);
  }
}
