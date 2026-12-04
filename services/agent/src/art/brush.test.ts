import { beforeEach, describe, expect, it, vi } from 'vitest';

import { brushes, chooseBrush, forgetQueues, readQueues, sdxlKits, waitOf } from './brush.js';
import { artPrompt, flux, kitIds, sdxl } from './kits.js';

const status = (flux: number, albedo: number) => [
  { name: 'Flux.1-Schnell fp8 (Compact)', count: 6, eta: flux, jobs: 1 },
  { name: 'AlbedoBase XL 3.1', count: 7, eta: albedo, jobs: 1 },
  { name: 'Juggernaut XL', count: 0, eta: 0, jobs: 0 },
];
const answering = (value: unknown) =>
  vi.fn(async () => Response.json(value)) as unknown as typeof fetch;

describe('the freest brush', () => {
  beforeEach(() => forgetQueues());

  it('reads the queues at most once a minute, without models nobody runs', async () => {
    const send = answering(status(617, 62));
    let time = 0;
    const queues = await readQueues(send, () => time);
    expect(queues.get('Flux.1-Schnell fp8 (Compact)')).toBe(617);
    expect(queues.has('Juggernaut XL')).toBe(false);
    time = 59_000;
    await readQueues(send, () => time);
    expect(send).toHaveBeenCalledTimes(1);
    time = 61_000;
    await readQueues(send, () => time);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('knows nothing when the queues cannot be read, and keeps the usual brush', async () => {
    const queues = await readQueues((async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch);
    expect(queues.size).toBe(0);
    expect(waitOf(flux, queues)).toBeNull();
    expect(chooseBrush('gouache', queues)).toBe('flux');
  });

  it('waits for FLUX while its queue is short, and takes the quicker SDXL when it is long', async () => {
    expect(chooseBrush('gouache', await readQueues(answering(status(120, 62))))).toBe('flux');
    forgetQueues();
    expect(chooseBrush('gouache', await readQueues(answering(status(617, 62))))).toBe('sdxl');
    forgetQueues();
    expect(chooseBrush('gouache', await readQueues(answering(status(617, 500))))).toBe('flux');
    forgetQueues();
    expect(chooseBrush('gouache', await readQueues(answering([status(0, 62)[1]])))).toBe('sdxl');
  });

  it('gives SDXL its unwanted words and only paints the styles it is good at', () => {
    for (const kit of kitIds) {
      const request = { kit, kind: 'cutout', subject: 'A cat' } as const;
      expect(artPrompt(request).negative, kit).toBeUndefined();
      const painted = artPrompt(request, brushes.sdxl);
      expect(painted.preset).toBe(sdxl);
      expect(painted.negative, kit).toContain('letters');
    }
    expect([...sdxlKits].every((kit) => kitIds.includes(kit))).toBe(true);
    const slowFlux = new Map([
      [flux.models[0]!, 900],
      [sdxl.models[0]!, 60],
    ]);
    expect(chooseBrush('papercut', slowFlux)).toBe('flux');
    expect(chooseBrush('landscape', slowFlux, true)).toBe('sdxl');
    expect(chooseBrush('ink', slowFlux)).toBe('sdxl');
  });
});
