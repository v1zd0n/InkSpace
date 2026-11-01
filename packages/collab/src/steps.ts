import type { Surface } from './messages.js';

/** What a step that arrives is: the next one, one already drawn, or after some that are missing. */
export type StepArrival = 'next' | 'seen' | 'gap';

/**
 * The order of each person's steps on each surface. A step usually arrives over the room's
 * channel; one that was missed (a dropped message, a reconnect) leaves a gap, which the room
 * fills from the database before going on. A step that arrives twice is drawn once.
 */
export class StepLog {
  private readonly expected = new Map<string, number>();

  private key(author: string, surface: Surface) {
    return `${author}|${surface}`;
  }

  /** The next step expected of someone (0 at first). */
  next(author: string, surface: Surface): number {
    return this.expected.get(this.key(author, surface)) ?? 0;
  }

  /** What an arriving step is; a `next` one is counted as drawn. */
  take(author: string, surface: Surface, seq: number): StepArrival {
    const next = this.next(author, surface);
    if (seq < next) return 'seen';
    if (seq > next) return 'gap';
    this.expected.set(this.key(author, surface), next + 1);
    return 'next';
  }

  /** Starts someone's count after a snapshot that covers their steps up to `seq`. */
  startAfter(author: string, surface: Surface, seq: number): void {
    const key = this.key(author, surface);
    this.expected.set(key, Math.max(this.expected.get(key) ?? 0, seq + 1));
  }
}

/** Steps in the order to draw them: each author's by their count (the authors' order is free). */
export function inOrder<T extends { author: string; surface: Surface; seq: number }>(
  steps: readonly T[],
): T[] {
  return [...steps].sort(
    (a, b) =>
      a.author.localeCompare(b.author) || a.surface.localeCompare(b.surface) || a.seq - b.seq,
  );
}
