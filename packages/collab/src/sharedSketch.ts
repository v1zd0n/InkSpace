import type { Stroke } from '@ssb/sketch';

import type { Change } from './messages.js';

/**
 * The sketch of a room: every stroke anyone added and nobody took away. Adding and taking away
 * work in any order (a stroke taken away before it arrived stays away), so every browser ends
 * with the same strokes, in the order they were drawn.
 */
export class SharedSketch {
  private readonly strokes = new Map<string, { stroke: Stroke; author: string }>();
  private readonly removed = new Set<string>();

  /** Applies a step of the sketch; true when the sketch changed. */
  apply(author: string, change: Change): boolean {
    if (change.kind === 'sketch-add') {
      let changed = false;
      for (const stroke of change.strokes) {
        if (this.removed.has(stroke.id) || this.strokes.has(stroke.id)) continue;
        this.strokes.set(stroke.id, { stroke, author });
        changed = true;
      }
      return changed;
    }
    if (change.kind === 'sketch-remove') {
      let changed = false;
      for (const id of change.ids) {
        this.removed.add(id);
        if (this.strokes.delete(id)) changed = true;
      }
      return changed;
    }
    return false;
  }

  /** Who drew a stroke, if it is there. */
  authorOf(id: string): string | null {
    return this.strokes.get(id)?.author ?? null;
  }

  /** The strokes in the order they were drawn (the time of their first point, then their id). */
  list(): Stroke[] {
    const start = (stroke: Stroke) => stroke.points[0]?.[2] ?? 0;
    return [...this.strokes.values()]
      .map((item) => item.stroke)
      .sort((a, b) => start(a) - start(b) || a.id.localeCompare(b.id));
  }

  /** How many strokes each person drew, for the words that describe the sketch. */
  countsByAuthor(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const { author } of this.strokes.values())
      counts.set(author, (counts.get(author) ?? 0) + 1);
    return counts;
  }
}
