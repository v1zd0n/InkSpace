import sharp from 'sharp';

/** A plain picture of the given size and format, made in memory for tests. */
export function testImage(
  width: number,
  height: number,
  format: 'jpeg' | 'png' | 'webp' | 'gif' = 'jpeg',
): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#ff8b5a' } })
    .toFormat(format)
    .toBuffer();
}
