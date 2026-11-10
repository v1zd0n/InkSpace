import { svgPathProperties } from 'svg-path-properties';

import {
  type ArtPlan,
  type DrawingPart,
  type DrawingRequest,
  pathSchema,
  type Stroke,
} from './protocol.js';
import type { z } from 'zod';

/** Sample a model-written SVG path into bounded editor strokes; never render model SVG. */
export function pathStrokes(path: z.infer<typeof pathSchema>, fitNewArt = false): Stroke[] {
  // Absolute M makes independent subpaths explicit. Relative m could depend on the last path,
  // so ask the model to repair it rather than draw spurious connecting lines.
  if (
    !/^\s*M/.test(path.d) ||
    /[^MmLlHhVvCcSsQqTtAaZz\d\s.,+eE-]/.test(path.d) ||
    /m/.test(path.d)
  ) {
    throw new Error('Use SVG paths starting with absolute M and numeric coordinates.');
  }
  const parts = path.d.trim().split(/(?=M)/).filter(Boolean);
  if (parts.length > 16) throw new Error('Too many subpaths.');
  return parts.map((d) => {
    const curve = new svgPathProperties(d);
    const length = curve.getTotalLength();
    if (!Number.isFinite(length) || length <= 0 || length > 5000)
      throw new Error('Invalid path length.');
    const count = Math.min(79, Math.max(2, Math.ceil(length / 1.5)));
    const points = Array.from({ length: count + 1 }, (_, i) => {
      const point = curve.getPointAtLength((i / count) * length);
      if (
        ![point.x, point.y].every(
          (n) => Number.isFinite(n) && n >= (fitNewArt ? -100 : 0) && n <= (fitNewArt ? 200 : 100),
        )
      ) {
        throw new Error('All path points must be inside the 0 to 100 drawing grid.');
      }
      return `${Math.round(point.x * 10) / 10},${Math.round(point.y * 10) / 10}`;
    }).join(' ');
    const closed = /[zZ]\s*$/.test(d);
    if (path.fill && !closed) throw new Error('Filled paths must close with Z.');
    return {
      points,
      brush: 'pen',
      color: path.color,
      width: path.width,
      ...(closed ? { closed: true } : {}),
      ...(path.fill ? { fill: path.fill } : {}),
    };
  });
}

/** Resolve every target and validate the whole turn before sending any drawing to the editor. */
export function prepareArt(plan: ArtPlan, request: DrawingRequest, id: string): DrawingPart | null {
  const drawings = request.canvas?.drawings ?? [];
  for (const change of plan.changes ?? []) {
    const target = change.target ?? request.canvas?.selected ?? drawings.at(-1)?.id;
    if (!drawings.some((drawing) => drawing.id === target))
      throw new Error('Unknown change target.');
    change.target = target;
    if (change.change === 'recolor' && !change.color) throw new Error('Recolor needs a color.');
    if (['left', 'right', 'up', 'down'].includes(change.change) && (change.amount ?? 80) <= 0) {
      throw new Error('Movement distance must be positive.');
    }
  }
  const art = plan.artwork;
  if (!art) return null;
  const previous = art.target ? drawings.find((drawing) => drawing.id === art.target) : undefined;
  if (art.target && !previous?.strokes)
    throw new Error('Edit only a target whose strokes are provided.');
  if (!previous && art.removeStrokes?.length)
    throw new Error('Cannot remove strokes from a new drawing.');
  if (previous && (art.removeStrokes ?? []).some((index) => index >= previous.strokes!.length)) {
    throw new Error('Unknown stroke index.');
  }
  if ((plan.changes ?? []).some((change) => change.target === art.target)) {
    throw new Error('Do not transform and redraw the same target in one turn.');
  }
  const remove = new Set(art.removeStrokes ?? []);
  const strokes = [
    ...(previous?.strokes ?? []).filter((_, index) => !remove.has(index)),
    ...art.paths.flatMap((path) => pathStrokes(path, !previous)),
  ];
  if (!previous && strokes.length) {
    const points = strokes.flatMap((stroke) =>
      stroke.points.split(' ').map((pair) => pair.split(',').map(Number)),
    );
    const minX = Math.min(...points.map((point) => point[0]!));
    const minY = Math.min(...points.map((point) => point[1]!));
    const maxX = Math.max(...points.map((point) => point[0]!));
    const maxY = Math.max(...points.map((point) => point[1]!));
    if (minX < 0 || minY < 0 || maxX > 100 || maxY > 100) {
      // Fit a slightly oversize new illustration as a whole. Edits keep their exact grid.
      const factor = 96 / Math.max(maxX - minX, maxY - minY, 1);
      for (const stroke of strokes)
        stroke.points = stroke.points
          .split(' ')
          .map((pair) => {
            const [x, y] = pair.split(',').map(Number);
            return `${Math.round((50 + (x! - (minX + maxX) / 2) * factor) * 10) / 10},${Math.round((50 + (y! - (minY + maxY) / 2) * factor) * 10) / 10}`;
          })
          .join(' ');
    }
  }
  if (strokes.length === 0 || strokes.length > 120)
    throw new Error('A drawing needs 1 to 120 strokes.');
  return {
    id,
    name: art.name,
    style: art.style,
    ...(art.place ? { place: art.place } : {}),
    ...(art.size ? { size: art.size } : {}),
    ...(previous ? { replaces: previous.id } : {}),
    strokes,
  };
}
