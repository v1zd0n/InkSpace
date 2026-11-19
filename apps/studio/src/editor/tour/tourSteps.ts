import { create } from 'zustand';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';

/**
 * The welcome in the editor: a few steps with the snail, each pointing at the real control it
 * talks about. Shown once in this browser; it can be shown again from the editor's settings or
 * the list of keys.
 */

export interface TourStep {
  id: 'welcome' | 'sketch' | 'blocks' | 'pages' | 'assistant' | 'publish';
  /** The control the step points at (null: the welcome, in the middle). */
  target: string | null;
}

export const tourSteps: readonly TourStep[] = [
  { id: 'welcome', target: null },
  { id: 'sketch', target: '.dock-button[data-section="sketch"]' },
  { id: 'blocks', target: '.dock-button[data-section="blocks"]' },
  { id: 'pages', target: '.pages-menu__button' },
  // The snail's own button: the one for drawing together looks the same.
  { id: 'assistant', target: '[data-tour="assistant"]' },
  { id: 'publish', target: '[data-tour="publish"]' },
];

const storageKey = 'ssb.editor.tour';

/** Whether this browser has seen the welcome. */
export function tourSeen(): boolean {
  return readStorage(safeLocalStorage(), storageKey) === 'seen';
}

/** The first of the elements a step points at that is on the screen, if any. */
export function tourTarget(step: TourStep, root: ParentNode = document): HTMLElement | null {
  if (!step.target) return null;
  const found = [...root.querySelectorAll<HTMLElement>(step.target)];
  return found.find((element) => element.getClientRects().length > 0) ?? found[0] ?? null;
}

interface TourState {
  /** The step shown, null when the welcome is closed. */
  step: number | null;
  start(): void;
  go(step: number): void;
  /** Closes the welcome; it is not shown again by itself. */
  end(): void;
}

export const useTour = create<TourState>()((set) => ({
  step: null,
  start: () => set({ step: 0 }),
  go: (step) => set({ step: Math.max(0, Math.min(tourSteps.length - 1, step)) }),
  end: () => {
    writeStorage(safeLocalStorage(), storageKey, 'seen');
    set({ step: null });
  },
}));
