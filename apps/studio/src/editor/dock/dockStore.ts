import { create } from 'zustand';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';

/** The sections around the site: the three ways of working on it, and the settings. */
export const dockSections = ['blocks', 'sketch', 'paint', 'settings'] as const;
export type DockSection = (typeof dockSections)[number];
export type DockSide = 'left' | 'right';

interface DockLayout {
  /** Which side of the site each section is on. */
  sides: Record<DockSection, DockSide>;
  /** Sections folded to their title. */
  folded: Record<DockSection, boolean>;
}

const storageKey = 'ssb.editor.dock';

const everyRight: DockLayout = {
  sides: { blocks: 'right', sketch: 'right', paint: 'right', settings: 'right' },
  folded: { blocks: false, sketch: false, paint: false, settings: false },
};

/** The layout kept in this browser, or everything on the right, unfolded. */
export function readLayout(text: string | null): DockLayout {
  if (!text) return everyRight;
  try {
    const kept = JSON.parse(text) as Partial<DockLayout>;
    const sides = { ...everyRight.sides };
    const folded = { ...everyRight.folded };
    for (const section of dockSections) {
      const side = kept.sides?.[section];
      if (side === 'left' || side === 'right') sides[section] = side;
      if (typeof kept.folded?.[section] === 'boolean') folded[section] = kept.folded[section];
    }
    return { sides, folded };
  } catch {
    return everyRight;
  }
}

interface DockState extends DockLayout {
  /** The section goes to the other side of the site. */
  move(section: DockSection): void;
  /** Every section goes to one side. */
  moveAll(side: DockSide): void;
  setFolded(section: DockSection, folded: boolean): void;
}

const keep = (layout: DockLayout) =>
  writeStorage(safeLocalStorage(), storageKey, JSON.stringify(layout));

/** Where the sections are and which are folded, kept in this browser. */
export const useDock = create<DockState>()((set, get) => ({
  ...readLayout(readStorage(safeLocalStorage(), storageKey)),
  move: (section) => {
    const { sides, folded } = get();
    const next = {
      sides: { ...sides, [section]: sides[section] === 'left' ? 'right' : 'left' },
      folded,
    };
    keep(next);
    set(next);
  },
  moveAll: (side) => {
    const { folded } = get();
    const sides = Object.fromEntries(dockSections.map((section) => [section, side])) as Record<
      DockSection,
      DockSide
    >;
    keep({ sides, folded });
    set({ sides });
  },
  setFolded: (section, isFolded) => {
    const { sides, folded } = get();
    const next = { sides, folded: { ...folded, [section]: isFolded } };
    keep(next);
    set(next);
  },
}));
