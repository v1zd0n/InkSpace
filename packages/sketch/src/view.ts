/** Zoom steps of the canvas, as a share of "the whole width fits". */
export const zoomLevels = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;

export function clampZoom(zoom: number): number {
  return Math.min(Math.max(zoom, zoomLevels[0]), zoomLevels[zoomLevels.length - 1]!);
}

/** The next zoom step in or out from any zoom (also from one between the steps). */
export function nextZoom(zoom: number, direction: 'in' | 'out'): number {
  if (direction === 'in') return zoomLevels.find((level) => level > zoom + 1e-6) ?? clampZoom(zoom);
  return [...zoomLevels].reverse().find((level) => level < zoom - 1e-6) ?? clampZoom(zoom);
}

/**
 * Screen pixels per sketch unit: at zoom 1 the sketch's whole width fits the visible width.
 * Never zero, so coordinates can always be converted back.
 */
export function viewScale(visibleWidth: number, sketchWidth: number, zoom: number): number {
  return (Math.max(visibleWidth, 1) / sketchWidth) * zoom;
}
