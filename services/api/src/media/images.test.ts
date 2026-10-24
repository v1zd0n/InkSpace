import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { testImage } from '../test/images.js';
import { prepareImage, sniffImageType, variantWidths } from './images.js';

describe('sniffImageType', () => {
  it('knows JPEG, PNG, WebP and GIF by their first bytes', async () => {
    expect(sniffImageType(await testImage(10, 10, 'jpeg'))).toBe('image/jpeg');
    expect(sniffImageType(await testImage(10, 10, 'png'))).toBe('image/png');
    expect(sniffImageType(await testImage(10, 10, 'webp'))).toBe('image/webp');
    expect(sniffImageType(await testImage(10, 10, 'gif'))).toBe('image/gif');
  });

  it('refuses anything else, whatever the file is called', () => {
    expect(sniffImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffImageType(Buffer.from('%PDF-1.7'))).toBeNull();
    expect(sniffImageType(Buffer.alloc(0))).toBeNull();
  });
});

describe('prepareImage', () => {
  it('makes smaller WebP versions only for the widths below the original', async () => {
    const image = await prepareImage(await testImage(1200, 600), 'image/jpeg');
    expect(image).toMatchObject({ contentType: 'image/jpeg', width: 1200, height: 600 });
    expect(image.variants.map(({ width }) => width)).toEqual(
      variantWidths.filter((width) => width < 1200),
    );
    for (const variant of image.variants) {
      expect(variant.contentType).toBe('image/webp');
      const meta = await sharp(variant.bytes).metadata();
      expect(meta.format).toBe('webp');
      expect(meta.width).toBe(variant.width);
      expect(variant.height).toBe(Math.round((variant.width * 600) / 1200));
    }
  });

  it('makes no versions of a small picture', async () => {
    const image = await prepareImage(await testImage(300, 200, 'png'), 'image/png');
    expect(image.variants).toEqual([]);
    expect(image.width).toBe(300);
  });

  it('removes hidden data such as the place a photo was taken', async () => {
    const withGps = await sharp(await testImage(50, 50))
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '42/1 41/1 0/1' } })
      .jpeg()
      .toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeDefined();
    const image = await prepareImage(withGps, 'image/jpeg');
    expect((await sharp(image.bytes).metadata()).exif).toBeUndefined();
  });

  it('keeps a GIF as it is, so animations keep moving', async () => {
    const gif = await testImage(800, 400, 'gif');
    const image = await prepareImage(gif, 'image/gif');
    expect(image.bytes.equals(gif)).toBe(true);
    expect(image.variants).toEqual([]);
  });

  it('refuses a file that only starts like a picture', async () => {
    const broken = Buffer.concat([(await testImage(10, 10, 'png')).subarray(0, 16)]);
    await expect(prepareImage(broken, 'image/png')).rejects.toThrow();
  });
});
