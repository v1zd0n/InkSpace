import { setTimeout as sleep } from 'node:timers/promises';
import sharp from 'sharp';
import { z } from 'zod';

import type { BrushName } from './brush.js';

import { hordeBase, type HordeSettings, readJob, resultSchema } from '../drawing/horde.js';
import { DrawingProviderError } from '../drawing/provider.js';
import type { ArtPrompt } from './kits.js';

/** One request for pictures: the prompt, its size and how many to paint at once. */
export interface ArtJob extends ArtPrompt {
  width: number;
  height: number;
  /** Candidates painted in one request, to choose the best of. */
  count: number;
  /** Upscalers and the like run by the worker after painting (e.g. RealESRGAN_x2plus). */
  postProcessing?: readonly string[];
  /** Paint on a transparent background (a cut-out), where the model can. */
  transparent?: boolean;
  seed?: string;
  /** Base64 WebP supplied with the user's permission for an image-to-image scene. */
  reference?: string;
}

export interface ArtResult {
  bytes: Buffer;
  model: string;
  seed?: string;
}

export interface ArtProgress {
  phase: 'queued' | 'painting' | 'done';
  position?: number;
  seconds?: number;
  /** The model that paints it (paintSlot says it, for people). */
  brush?: BrushName;
}

/** Without a connection a job is asked about this many more times, so often (five minutes). */
const lostReads = 20;
const lostPauseMs = 15_000;

/** Sides are multiples of 64 between 64 and 3072, as AI Horde takes them. */
const side = (value: number) => Math.min(3072, Math.max(64, Math.round(value / 64) * 64));

/** The body of a generation request for AI Horde. */
export function hordePayload(job: ArtJob, dryRun = false) {
  const transparent = Boolean(job.transparent && job.preset.transparent);
  return {
    prompt: job.negative ? `${job.prompt} ### ${job.negative}` : job.prompt,
    models: [...job.preset.models],
    ...(job.reference ? { source_image: job.reference, source_processing: 'img2img' } : {}),
    params: {
      ...job.preset.params,
      width: side(job.width),
      height: side(job.height),
      n: Math.min(Math.max(1, Math.round(job.count)), 4),
      ...(job.seed ? { seed: job.seed } : {}),
      ...(job.postProcessing?.length ? { post_processing: [...job.postProcessing] } : {}),
      ...(transparent ? { transparent: true } : {}),
      ...(job.reference ? { denoising_strength: 0.38 } : {}),
    },
    nsfw: false,
    censor_nsfw: true,
    // Pictures for sites are never shared for training. An account with few kudos may get a
    // smaller picture rather than none (it is enlarged when it is saved, see sheet.ts).
    shared: false,
    allow_downgrade: true,
    trusted_workers: false,
    slow_workers: true,
    r2: false,
    replacement_filter: true,
    ...(dryRun ? { dry_run: true } : {}),
  };
}

const headersOf = (settings: HordeSettings) => ({
  apikey: settings.apiKey,
  'content-type': 'application/json',
  'Client-Agent': 'InkSpace:0.2:https://github.com/v1zd0n/InkSpace',
});

/** What a job would cost in kudos, without painting anything (`dry_run`). */
export async function kudosCost(
  job: ArtJob,
  settings: HordeSettings,
  send: typeof fetch = fetch,
): Promise<number> {
  if (!settings.apiKey) throw new DrawingProviderError('drawing_image_key_missing', 503);
  const response = await send(`${hordeBase}/generate/async`, {
    method: 'POST',
    headers: headersOf(settings),
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify(hordePayload(job, true)),
  });
  if (!response.ok) throw new DrawingProviderError('drawing_image_unavailable', 503);
  return z.object({ kudos: z.number().nonnegative() }).parse(await response.json()).kudos;
}

/**
 * Paints the candidates of one job on AI Horde: sends it once, follows the queue and downloads
 * the pictures. A lost connection only repeats the reading of the same job, never the request;
 * a stopped or failed job is withdrawn, so no kudos are spent on pictures nobody waits for.
 */
export async function runArtJob(
  job: ArtJob,
  settings: HordeSettings,
  {
    signal = new AbortController().signal,
    send = fetch,
    pause = (ms: number, abort: AbortSignal) => sleep(ms, undefined, { signal: abort }),
    onProgress = () => undefined,
    onQueued = () => undefined,
    resume,
    waitMs = 45 * 60_000,
  }: {
    signal?: AbortSignal;
    send?: typeof fetch;
    pause?: (ms: number, signal: AbortSignal) => Promise<unknown>;
    onProgress?: (progress: ArtProgress) => void;
    /** Told the id of the job once it is in the queue, to come back to it after a stop. */
    onQueued?: (id: string) => void | Promise<void>;
    /** The id of a job sent before: it is followed instead of sending the request again. */
    resume?: string;
    waitMs?: number;
  } = {},
): Promise<ArtResult[]> {
  if (!settings.apiKey) throw new DrawingProviderError('drawing_image_key_missing', 503);
  const headers = headersOf(settings);
  let id = resume;
  if (!id) {
    let queued: Response | undefined;
    // "Too many requests" means the job was not made: waiting and asking again is safe.
    for (let attempt = 0; attempt < 6; attempt += 1) {
      queued = await send(`${hordeBase}/generate/async`, {
        method: 'POST',
        headers,
        signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
        body: JSON.stringify(hordePayload(job)),
      });
      if (queued.status !== 429 || attempt === 5) break;
      const retry = Number(queued.headers.get('retry-after'));
      await pause(
        Number.isFinite(retry) && retry > 0 ? retry * 1000 : 20_000 * (attempt + 1),
        signal,
      );
    }
    if (!queued?.ok)
      throw new DrawingProviderError(
        queued?.status === 429 ? 'drawing_quota' : 'drawing_image_unavailable',
        queued?.status === 429 ? 429 : 503,
      );
    id = z.object({ id: z.string().min(1) }).parse(await queued.json()).id;
    await onQueued(id);
  }
  const check = `/generate/check/${encodeURIComponent(id)}`;
  const deadline = Date.now() + waitMs;
  let done = false;
  let lost = 0;
  /** Reads the job; a connection lost for a while does not lose a place in a long queue. */
  const read = async (path: string): Promise<unknown> => {
    for (;;) {
      try {
        const answer = await readJob(path, headers, signal, send, pause);
        lost = 0;
        return answer;
      } catch (error) {
        const network =
          error instanceof DrawingProviderError && error.code === 'drawing_network_error';
        if (!network || (lost += 1) > lostReads) throw error;
        await pause(lostPauseMs, signal);
      }
    }
  };
  try {
    while (Date.now() < deadline) {
      signal.throwIfAborted();
      const state = z
        .object({
          done: z.boolean(),
          faulted: z.boolean().optional(),
          processing: z.number().nullish(),
          queue_position: z.number().nullish(),
          wait_time: z.number().nullish(),
          is_possible: z.boolean().optional(),
        })
        .parse(await read(check));
      if (state.faulted || state.is_possible === false)
        throw new DrawingProviderError('drawing_image_unavailable', 503);
      if (state.done) {
        done = true;
        break;
      }
      onProgress({
        phase: (state.processing ?? 0) > 0 ? 'painting' : 'queued',
        ...(state.queue_position != null && state.queue_position >= 0
          ? { position: Math.floor(state.queue_position) }
          : {}),
        ...(state.wait_time != null && state.wait_time >= 0 ? { seconds: state.wait_time } : {}),
      });
      await pause(settings.pollMs, signal);
    }
    if (!done) throw new DrawingProviderError('drawing_image_timeout', 503);
    const data = resultSchema.parse(await read(`/generate/status/${encodeURIComponent(id)}`));
    if (data.shared) throw new DrawingProviderError('drawing_image_privacy', 503);
    const results: ArtResult[] = [];
    for (const generation of data.generations) {
      if (generation.censored || !/^[A-Za-z0-9+/=]+$/.test(generation.img)) continue;
      const bytes = Buffer.from(generation.img, 'base64');
      const meta = await sharp(bytes, { limitInputPixels: 3072 * 3072 })
        .metadata()
        .catch(() => null);
      if (!meta?.width || !meta.height || meta.width < 64 || meta.height < 64) continue;
      results.push({
        bytes,
        model: generation.model,
        ...(generation.seed ? { seed: generation.seed } : {}),
      });
    }
    if (!results.length) throw new DrawingProviderError('drawing_invalid_art', 502);
    onProgress({ phase: 'done' });
    return results;
  } finally {
    if (!done)
      await send(`${hordeBase}/generate/status/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
        signal: AbortSignal.timeout(5000),
      }).catch(() => undefined);
  }
}
