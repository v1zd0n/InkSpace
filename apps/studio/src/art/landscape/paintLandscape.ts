import {
  type Landscape,
  type LandscapeInput,
  layerNames,
  type LayerName,
  planLandscape,
} from './landscape';
import type { Fill, Layer } from './shapes';

/** Where a layer is drawn: the part of a canvas it needs (a stand-in in tests). */
export type Brush = Pick<
  CanvasRenderingContext2D,
  'fillStyle' | 'globalAlpha' | 'fill' | 'createLinearGradient' | 'createRadialGradient'
>;

function styleOf(brush: Brush, fill: Fill): string | CanvasGradient {
  if (typeof fill === 'string') return fill;
  const gradient =
    fill.type === 'linear'
      ? brush.createLinearGradient(0, fill.y1, 0, fill.y2)
      : brush.createRadialGradient(fill.x, fill.y, 0, fill.x, fill.y, fill.r);
  for (const { at, color, opacity = 1 } of fill.stops)
    gradient.addColorStop(
      at,
      `${color}${Math.round(opacity * 255)
        .toString(16)
        .padStart(2, '0')}`,
    );
  return gradient;
}

/** Draws a layer, shape over shape. */
export function drawLayer(
  brush: Brush,
  layer: Layer,
  path: (d: string) => Path2D = (d) => new Path2D(d),
): void {
  for (const { d, fill, opacity = 1, ring } of layer.shapes) {
    brush.fillStyle = styleOf(brush, fill);
    brush.globalAlpha = opacity;
    brush.fill(path(d), ring ? 'evenodd' : 'nonzero');
  }
  brush.globalAlpha = 1;
}

/** A little grain, so wide areas of one colour look painted and their gradients have no steps. */
export function addGrain(pixels: Uint8ClampedArray, random: () => number, strength = 7): void {
  for (let at = 0; at < pixels.length; at += 4) {
    if (!pixels[at + 3]) continue;
    const grain = (random() - 0.5) * strength;
    pixels[at] = pixels[at]! + grain;
    pixels[at + 1] = pixels[at + 1]! + grain;
    pixels[at + 2] = pixels[at + 2]! + grain;
  }
}

/** A layer as a picture: WebP, or PNG where the browser cannot write WebP. */
export async function layerPicture(layer: Layer, scale = 1): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(layer.width * scale);
  canvas.height = Math.round(layer.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no_canvas');
  context.scale(scale, scale);
  drawLayer(context, layer);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  addGrain(image.data, Math.random);
  context.putImageData(image, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('no_picture'))),
      'image/webp',
      0.86,
    ),
  );
}

export interface LandscapeDeps {
  picture: (layer: Layer) => Promise<Blob>;
  upload: (blob: Blob, name: string) => Promise<{ url: string }>;
}

/** Paints a landscape and puts its layers where the site can show them: their addresses. */
export async function paintLandscape(
  input: LandscapeInput,
  { picture, upload }: LandscapeDeps,
): Promise<Record<LayerName, string>> {
  const plan: Landscape = planLandscape(input);
  const urls = await Promise.all(
    layerNames.map(async (name) => {
      const blob = await picture(plan[name]);
      const type = blob.type === 'image/png' ? 'png' : 'webp';
      return (await upload(blob, `landscape-${name}.${type}`)).url;
    }),
  );
  return Object.fromEntries(layerNames.map((name, index) => [name, urls[index]!])) as Record<
    LayerName,
    string
  >;
}
