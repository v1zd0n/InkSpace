import type { PlacedShape, Stroke } from '@ssb/sketch';

import type { Change } from './messages.js';

/**
 * The sketch of a room: the strokes and ready-made shapes of everyone in it. Each person adds,
 * moves and takes away only their own, and each person's steps are applied in their order
 * (`StepLog`), so every browser ends with the same sketch whatever order different people's
 * steps arrive in – and undoing and redoing one's own strokes works like alone.
 */
export class SharedSketch {
  private readonly strokes = new Map<string, { stroke: Stroke; author: string }>();
  private readonly shapes = new Map<
    string,
    { shape: PlacedShape; author: string; order: number }
  >();
  /** How many shapes each person has placed so far (their own order, the same everywhere). */
  private readonly placed = new Map<string, number>();

  /** `owner`: the room's owner, who may also take away anyone's (turning the sketch into blocks). */
  constructor(private readonly owner?: string) {}

  /** Applies one step of someone; true when the sketch changed. */
  apply(author: string, change: Change): boolean {
    let changed = false;
    // Someone else's stroke or shape never changes by another's step.
    const own = (owner: string | undefined) => owner === undefined || owner === author;
    if (change.kind === 'sketch-add') {
      for (const stroke of change.strokes) {
        if (!own(this.strokes.get(stroke.id)?.author)) continue;
        this.strokes.set(stroke.id, { stroke, author });
        changed = true;
      }
    } else if (change.kind === 'sketch-shapes') {
      for (const shape of change.shapes) {
        const before = this.shapes.get(shape.id);
        if (!own(before?.author)) continue;
        let order = before?.order;
        if (order === undefined) {
          order = (this.placed.get(author) ?? 0) + 1;
          this.placed.set(author, order);
        }
        this.shapes.set(shape.id, { shape, author, order });
        changed = true;
      }
    } else if (change.kind === 'sketch-remove') {
      const mayRemove = (owner: string | undefined) =>
        owner !== undefined && (owner === author || author === this.owner);
      for (const id of change.ids) {
        if (mayRemove(this.strokes.get(id)?.author)) changed = this.strokes.delete(id) || changed;
        if (mayRemove(this.shapes.get(id)?.author)) changed = this.shapes.delete(id) || changed;
      }
    }
    return changed;
  }

  /** The strokes and shapes of one person (`mine`) or of everyone else. */
  partOf(person: string, mine: boolean): { strokes: Stroke[]; shapes: PlacedShape[] } {
    const keep = (author: string) => (author === person) === mine;
    return {
      strokes: this.strokeList().filter((stroke) => keep(this.strokes.get(stroke.id)!.author)),
      shapes: this.shapeList().filter((shape) => keep(this.shapes.get(shape.id)!.author)),
    };
  }

  /** Who drew a stroke or placed a shape, if it is there. */
  authorOf(id: string): string | null {
    return this.strokes.get(id)?.author ?? this.shapes.get(id)?.author ?? null;
  }

  /** The strokes in the order they were drawn (the time of their first point, then their id). */
  strokeList(): Stroke[] {
    const start = (stroke: Stroke) => stroke.points[0]?.[2] ?? 0;
    return [...this.strokes.values()]
      .map((item) => item.stroke)
      .sort((a, b) => start(a) - start(b) || a.id.localeCompare(b.id));
  }

  /** The shapes: each person's in the order they placed them, people by their id. */
  shapeList(): PlacedShape[] {
    return [...this.shapes.values()]
      .sort((a, b) => a.author.localeCompare(b.author) || a.order - b.order)
      .map((item) => item.shape);
  }

  /** How many strokes and shapes each person made, for the words that describe the sketch. */
  countsByAuthor(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const { author } of [...this.strokes.values(), ...this.shapes.values()]) {
      counts.set(author, (counts.get(author) ?? 0) + 1);
    }
    return counts;
  }
}
