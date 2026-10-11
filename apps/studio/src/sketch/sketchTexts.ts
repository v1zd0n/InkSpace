import type { PlacedShape, ShapeKind, ShapeSummary, SketchSummary } from '@ssb/sketch';
import type { TFunction } from 'i18next';

type Region = `${'top' | 'middle' | 'bottom'}-${'left' | 'centre' | 'right'}`;

/** "Снимка" for an image shape, and so on. */
export function shapeName(t: TFunction, kind: ShapeKind): string {
  return t(`sketch.shapes.${kind}`);
}

/**
 * The accessible name of a shape on the sheet: what it is, where it is and how big, e.g.
 * "Снимка, горе вляво, 560 на 360".
 */
export function shapeLabel(t: TFunction, shape: ShapeSummary): string {
  return t('sketch.shapeLabel', {
    name: shapeName(t, shape.kind),
    region: t(`sketch.region.${`${shape.row}-${shape.column}` as Region}`),
    width: Math.round(shape.width),
    height: Math.round(shape.height),
  });
}

/** What the screen reader hears after a shape moved or changed size by keyboard. */
export function shapePlacement(t: TFunction, shape: PlacedShape): string {
  return t('sketch.placement', {
    name: shapeName(t, shape.kind),
    x: Math.round(shape.x),
    y: Math.round(shape.y),
    width: Math.round(shape.width),
    height: Math.round(shape.height),
  });
}

/** The text description of the sheet: how many lines, and every shape with where it is. */
export function describeSketch(t: TFunction, summary: SketchSummary): string {
  if (summary.strokes === 0 && summary.shapes.length === 0) return t('sketch.summary.empty');
  const counts = t('sketch.summary.counts', {
    strokes: t('sketch.summary.strokes', { count: summary.strokes }),
    shapes: t('sketch.summary.shapes', { count: summary.shapes.length }),
  });
  if (summary.shapes.length === 0) return counts;
  const list = summary.shapes
    .map((shape) =>
      t('sketch.summary.item', {
        name: shapeName(t, shape.kind),
        region: t(`sketch.region.${`${shape.row}-${shape.column}` as Region}`),
      }),
    )
    .join('; ');
  return t('sketch.summary.withShapes', { counts, list });
}
