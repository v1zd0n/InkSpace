import { create } from 'zustand';

import type { VisitorMode, VisitorTarget } from '../preview/bridge';

interface VisitorState {
  /** How the preview shows the page: as it is, or as one kind of visitor sees it. */
  mode: VisitorMode;
  /** What a visitor reaches with Tab, as the preview measured it (keyboard and hand modes). */
  targets: VisitorTarget[];
  /** The block a visitor is at now (read aloud, or reached with Tab), outlined in the preview. */
  spotlight: string | null;
  setMode(mode: VisitorMode): void;
  setTargets(targets: VisitorTarget[]): void;
  setSpotlight(id: string | null): void;
}

/** The visitor's eyes: shared by the control above the preview and the preview itself. */
export const useVisitor = create<VisitorState>()((set) => ({
  mode: 'none',
  targets: [],
  spotlight: null,
  setMode: (mode) => set({ mode, targets: [], spotlight: null }),
  setTargets: (targets) => set({ targets }),
  setSpotlight: (spotlight) => set({ spotlight }),
}));
