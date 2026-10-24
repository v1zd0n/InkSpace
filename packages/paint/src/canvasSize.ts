/**
 * Sizes for paintings that become pictures of a site, from a wide hero picture to a small icon.
 * The width and height are the picture's own pixels.
 */
export const canvasPresets = [
  { id: 'hero', width: 1920, height: 1080 },
  { id: 'wide', width: 1600, height: 900 },
  { id: 'banner', width: 1600, height: 500 },
  { id: 'square', width: 1080, height: 1080 },
  { id: 'portrait', width: 1080, height: 1350 },
  { id: 'logo', width: 512, height: 512 },
  { id: 'icon', width: 256, height: 256 },
] as const;
export type CanvasPreset = (typeof canvasPresets)[number];
export type CanvasPresetId = CanvasPreset['id'];

/** The largest and smallest side a painting may have. */
export const maxSide = 2400;
export const minSide = 64;

/** A size kept within the limits, in whole pixels. */
export function clampSize(width: number, height: number): { width: number; height: number } {
  const keep = (value: number) => Math.min(maxSide, Math.max(minSide, Math.round(value)));
  return { width: keep(width), height: keep(height) };
}

/** How much the painting is shrunk (never enlarged) to fit a view, with `margin` pixels free. */
export function fitScale(
  view: { width: number; height: number },
  painting: { width: number; height: number },
  margin = 32,
): number {
  if (view.width <= 0 || view.height <= 0) return 1;
  return Math.min(
    1,
    (view.width - margin * 2) / painting.width,
    (view.height - margin * 2) / painting.height,
  );
}

/** The zoom steps of the painting, relative to the size that fits the view. */
export const zoomSteps = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;

/** The next zoom step in or out from `zoom` (the same at either end). */
export function nextPaintZoom(zoom: number, direction: 'in' | 'out'): number {
  if (direction === 'in') return zoomSteps.find((step) => step > zoom + 0.001) ?? zoom;
  return [...zoomSteps].reverse().find((step) => step < zoom - 0.001) ?? zoom;
}
