import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';

import { removeBackground } from './background.js';

const source = () =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: '#aabbcc' } })
    .png()
    .toBuffer();

describe('local background removal', () => {
  it('keeps missed limbs and pale enclosed details opaque on a plain background', async () => {
    const rgb = Buffer.alloc(64 * 64 * 3, 255);
    for (let y = 10; y < 55; y++)
      for (let x = 12; x < 52; x++) {
        const at = (y * 64 + x) * 3;
        rgb[at] = 90;
        rgb[at + 1] = 55;
        rgb[at + 2] = 30;
      }
    // A white patch inside the body must not become a transparent hole.
    for (let y = 25; y < 35; y++)
      for (let x = 25; x < 35; x++) rgb.fill(255, (y * 64 + x) * 3, (y * 64 + x) * 3 + 3);
    const bytes = await sharp(rgb, { raw: { width: 64, height: 64, channels: 3 } })
      .png()
      .toBuffer();
    const predict = async () => {
      const mask = new Float32Array(320 * 320);
      // Simulate a model that found only the head, missing half the animal.
      for (let y = 50; y < 120; y++) for (let x = 65; x < 255; x++) mask[y * 320 + x] = 1;
      return mask;
    };
    const result = await sharp(await removeBackground(bytes, new AbortController().signal, predict))
      .raw()
      .toBuffer();
    expect(result[3]).toBe(0);
    expect([...result.subarray((48 * 64 + 20) * 4, (48 * 64 + 20) * 4 + 4)]).toEqual([
      90, 55, 30, 255,
    ]);
    expect([...result.subarray((30 * 64 + 30) * 4, (30 * 64 + 30) * 4 + 4)]).toEqual([
      255, 255, 255, 255,
    ]);
  });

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
