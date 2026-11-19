import sharp from 'sharp';

/** A checkerboard tile, so transparent parts of a cut-out show as transparent on a sheet. */
async function checkerboard(width: number, height: number): Promise<Buffer> {
  const cell = 16;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><pattern id="c" width="${cell * 2}" height="${cell * 2}" patternUnits="userSpaceOnUse"><rect width="${cell * 2}" height="${cell * 2}" fill="#ffffff"/><rect width="${cell}" height="${cell}" fill="#e6e6e6"/><rect x="${cell}" y="${cell}" width="${cell}" height="${cell}" fill="#e6e6e6"/></pattern></defs><rect width="100%" height="100%" fill="url(#c)"/></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

const label = (text: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="28" fill="#1f1626"/><text x="32" y="43" font-family="Arial, sans-serif" font-size="30" font-weight="700" fill="#ffffff" text-anchor="middle">${text}</text></svg>`,
  );

/**
 * The candidates of one picture side by side, each with its number, to choose from at a glance.
 * Cut-outs lie on a checkerboard, so what is transparent can be seen.
 */
export async function contactSheet(pictures: readonly Buffer[], tile = 560): Promise<Buffer> {
  const columns = Math.min(pictures.length, 2);
  const rows = Math.ceil(pictures.length / columns);
  const gap = 16;
  const width = columns * tile + (columns + 1) * gap;
  const height = rows * tile + (rows + 1) * gap;
  const layers = await Promise.all(
    pictures.map(async (picture, index) => {
      const left = gap + (index % columns) * (tile + gap);
      const top = gap + Math.floor(index / columns) * (tile + gap);
      const thumb = await sharp(picture)
        .resize({ width: tile, height: tile, fit: 'inside' })
        .png()
        .toBuffer({ resolveWithObject: true });
      const back = await checkerboard(thumb.info.width, thumb.info.height);
      return [
        { input: back, left, top },
        { input: thumb.data, left, top },
        { input: label(String(index + 1)), left: left + 8, top: top + 8 },
      ];
    }),
  );
  return sharp({ create: { width, height, channels: 3, background: '#f4efe6' } })
    .composite(layers.flat())
    .png()
    .toBuffer();
}

/**
 * The chosen picture as it goes on a site, as WebP. A scene fills a screen: it is brought to
 * `width` (a painting enlarged with Lanczos and a light sharpening keeps its brush strokes); a
 * cut-out is only made smaller, with a clean transparent edge.
 */
export async function exportPicture(
  picture: Buffer,
  { width, kind }: { width: number; kind: 'scene' | 'cutout' },
): Promise<Buffer> {
  if (kind === 'cutout')
    return sharp(picture)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 84, alphaQuality: 92, effort: 6 })
      .toBuffer();
  const { width: current = width } = await sharp(picture).metadata();
  const image = sharp(picture).resize({ width, kernel: 'lanczos3' });
  return (current < width ? image.sharpen({ sigma: 0.6 }) : image)
    .flatten({ background: '#ffffff' })
    .webp({ quality: 78, effort: 6 })
    .toBuffer();
}
