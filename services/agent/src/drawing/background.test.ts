import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';

import { removeBackground } from './background.js';

const source = () =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: '#aabbcc' } })
    .png()
    .toBuffer();

describe('local background removal', () => {
  it('preserves subject colours and applies a soft alpha mask without network access', async () => {
    const predict = vi.fn(async (input: Float32Array) => {
      expect(input).toHaveLength(320 * 320 * 3);
      expect([...input].every(Number.isFinite)).toBe(true);
      const mask = new Float32Array(320 * 320);
      for (let y = 80; y < 240; y++) for (let x = 80; x < 240; x++) mask[y * 320 + x] = 1;
      return mask;
    });
    const result = await sharp(
      await removeBackground(await source(), new AbortController().signal, predict),
    )
      .raw()
      .toBuffer();
    expect([...result.subarray(0, 4)]).toEqual([0, 0, 0, 0]);
    const center = (32 * 64 + 32) * 4;
    expect([...result.subarray(center, center + 4)]).toEqual([170, 187, 204, 255]);
  });

  it('rejects an empty mask and stops before inference when cancelled', async () => {
    await expect(
      removeBackground(
        await source(),
        new AbortController().signal,
        async () => new Float32Array(320 * 320),
      ),
    ).rejects.toThrow('drawing_transparency_unavailable');
    const controller = new AbortController();
    controller.abort();
    const predict = vi.fn();
    await expect(removeBackground(await source(), controller.signal, predict)).rejects.toThrow();
    expect(predict).not.toHaveBeenCalled();
  });
});
