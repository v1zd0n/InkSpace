import { z } from 'zod';

import { flux, type KitId, type ModelPreset, sdxl } from './kits.js';

/**
 * Which model of AI Horde paints the pictures of a site. FLUX follows a long description best,
 * but its free queue may be many minutes long while the SDXL models beside it are almost free.
 * The queues are read at most once a minute, so the pictures of one site, which start together,
 * are painted by the same model and look like one hand's work.
 */

export const brushNames = ['flux', 'sdxl'] as const;
export type BrushName = (typeof brushNames)[number];

export const brushes: Readonly<Record<BrushName, ModelPreset>> = { flux, sdxl };

/**
 * The styles SDXL paints well, tried out with `art … --brush sdxl` on 2 December 2026: its scenes
 * are good in all eight, but its cut-outs come with ground under them (landscape), odd bodies
 * (cartoon) or in pieces (papercut), so those styles wait for FLUX.
 */
export const sdxlKits: ReadonlySet<KitId> = new Set(['gouache', 'ink', 'flat', 'riso', 'linocut']);

/** A queue of FLUX up to this long is worth waiting for. */
export const fluxPatienceSeconds = 240;

const statusSchema = z.array(
  z.object({ name: z.string(), count: z.number(), eta: z.number().nonnegative() }),
);

/** How long each model's queue is, in seconds, for the models somebody runs now. */
export type Queues = ReadonlyMap<string, number>;

let kept: { at: number; queues: Queues } | null = null;

/** Forgets the queues read before (tests). */
export function forgetQueues(): void {
  kept = null;
}

/** The queues of AI Horde now (read once a minute); empty when they cannot be read. */
export async function readQueues(
  send: typeof fetch = fetch,
  now: () => number = Date.now,
): Promise<Queues> {
  if (kept && now() - kept.at < 60_000) return kept.queues;
  let queues: Queues = new Map();
  try {
    const response = await send('https://aihorde.net/api/v2/status/models?type=image', {
      headers: { 'Client-Agent': 'InkSpace:0.2:https://github.com/v1zd0n/InkSpace' },
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok)
      queues = new Map(
        statusSchema
          .parse(await response.json())
          .filter((model) => model.count > 0)
          .map((model) => [model.name, model.eta]),
      );
  } catch {
    // Not known: the usual brush is used.
  }
  kept = { at: now(), queues };
  return queues;
}

/** The shortest queue of a preset's models, or null when none of them is known to run. */
export function waitOf(preset: ModelPreset, queues: Queues): number | null {
  const waits = preset.models.flatMap((model) => {
    const wait = queues.get(model);
    return wait === undefined ? [] : [wait];
  });
  return waits.length ? Math.min(...waits) : null;
}

/** FLUX when it is free or nothing is known; SDXL when FLUX is slow and SDXL far quicker. */
export function chooseBrush(kit: KitId, queues: Queues, scene = false): BrushName {
  const slow = waitOf(flux, queues);
  const quick = waitOf(sdxl, queues);
  if ((!scene && !sdxlKits.has(kit)) || quick === null) return 'flux';
  if (slow === null) return queues.size ? 'sdxl' : 'flux';
  if (scene) return quick < slow ? 'sdxl' : 'flux';
  return slow > fluxPatienceSeconds && quick < slow / 2 ? 'sdxl' : 'flux';
}
