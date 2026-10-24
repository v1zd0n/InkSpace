/**
 * Undo and redo for a painting: whole snapshots of the layer, newest last. Snapshots are big (a
 * 1920 × 1080 painting is 8 MB), so the history keeps as many as fit in `budget` bytes, always at
 * least the present and one step back.
 */
export interface Snapshots<T> {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
}

export function startSnapshots<T>(present: T): Snapshots<T> {
  return { past: [], present, future: [] };
}

/** A new present after a change; what was undone before is gone, the oldest steps fall off. */
export function pushSnapshot<T>(
  history: Snapshots<T>,
  next: T,
  sizeOf: (snapshot: T) => number,
  budget: number,
): Snapshots<T> {
  const past = [...history.past, history.present];
  let total = sizeOf(next) + past.reduce((sum, snapshot) => sum + sizeOf(snapshot), 0);
  while (past.length > 1 && total > budget) total -= sizeOf(past.shift()!);
  return { past, present: next, future: [] };
}

export function undoSnapshot<T>(history: Snapshots<T>): Snapshots<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoSnapshot<T>(history: Snapshots<T>): Snapshots<T> {
  const next = history.future[0];
  if (next === undefined) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future: history.future.slice(1),
  };
}

/** About 160 MB of snapshots: around 20 steps of a 1920 × 1080 painting. */
export const historyBudget = 160 * 1024 * 1024;
