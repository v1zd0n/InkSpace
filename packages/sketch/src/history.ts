import type { Sketch } from './types.js';

/** Undo and redo for the drawing canvas: whole sketches, which share their unchanged strokes. */
export interface SketchHistory {
  past: Sketch[];
  present: Sketch;
  future: Sketch[];
  /** Changes with the same group in a row (one shape moved step by step) are one undo step. */
  group: string | null;
}

/** How many steps back undo can go. */
export const historyLimit = 100;

export function startHistory(sketch: Sketch): SketchHistory {
  return { past: [], present: sketch, future: [], group: null };
}

/** Records a new state. Redo steps are dropped, like in every editor. */
export function commit(history: SketchHistory, next: Sketch, group?: string): SketchHistory {
  if (next === history.present) return history;
  if (group && group === history.group) {
    return { ...history, present: next, future: [] };
  }
  return {
    past: [...history.past, history.present].slice(-historyLimit),
    present: next,
    future: [],
    group: group ?? null,
  };
}

export function undo(history: SketchHistory): SketchHistory {
  const previous = history.past.at(-1);
  if (!previous) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    group: null,
  };
}

export function redo(history: SketchHistory): SketchHistory {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return { past: [...history.past, history.present], present: next, future: rest, group: null };
}
