import type { BlockRegistry } from '@ssb/blocks';
import { type Box, type Recognizer, type Sketch, sketchToPage } from '@ssb/sketch';

/** At least this sure, the reading is said as sure; below it, as a guess. */
export const sureReading = 0.6;

/** What a drawn sign is being read as, while it is drawn. */
export interface LiveReading {
  id: string;
  type: string;
  box: Box;
  confidence: number;
  sure: boolean;
}

/**
 * What the drawing on the sheet is read as right now: every block the pipeline sees in it, with
 * where it is and how sure it is. Nothing is put on the page.
 */
export function liveReading(
  sketch: Sketch,
  options: { registry: BlockRegistry; recognizer: Recognizer; tremor?: boolean },
): LiveReading[] {
  if (sketch.strokes.length === 0 && sketch.shapes.length === 0) return [];
  const { candidates } = sketchToPage(sketch, options);
  return candidates.map((candidate) => ({
    id: candidate.id,
    type: candidate.type,
    box: candidate.box,
    confidence: candidate.confidence,
    sure: candidate.confidence >= sureReading,
  }));
}

/** The box around everything drawn, in sketch units; null on an empty sheet. */
export function drawnBox(sketch: Sketch): Box | null {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const stroke of sketch.strokes) {
    for (const [x, y] of stroke.points) {
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  for (const shape of sketch.shapes) {
    left = Math.min(left, shape.x);
    top = Math.min(top, shape.y);
    right = Math.max(right, shape.x + shape.width);
    bottom = Math.max(bottom, shape.y + shape.height);
  }
  return Number.isFinite(left)
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : null;
}
