import { create } from 'zustand';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';

/** The sections around the site: the three ways of working on it, and the settings. */
export const dockSections = ['blocks', 'sketch', 'paint', 'settings'] as const;
export type DockSection = (typeof dockSections)[number];
export type DockSide = 'left' | 'right';
export const dockSides: readonly DockSide[] = ['left', 'right'];

/** How wide a column of sections may be, in percent of the editor's width. */
export const minWidth = 15;
export const maxWidth = 80;
/** The site in the middle keeps at least this much of the width. */
export const minSite = 20;
/** A column starts at half the screen. */
export const startWidth = 50;

export interface DockLayout {
  /** Which side of the site each section is on. */
  sides: Record<DockSection, DockSide>;
  /** Sections folded to their title. */
  folded: Record<DockSection, boolean>;
  /** How wide each column is, in percent of the editor's width. */
  widths: Record<DockSide, number>;
  /** Columns folded to a narrow strip of their sections' icons. */
  collapsed: Record<DockSide, boolean>;
}

const storageKey = 'ssb.editor.dock';

const clampWidth = (value: number) => Math.min(maxWidth, Math.max(minWidth, Math.round(value)));

const startLayout: DockLayout = {
  sides: { blocks: 'right', sketch: 'right', paint: 'right', settings: 'right' },
  folded: { blocks: false, sketch: false, paint: false, settings: false },
  widths: { left: startWidth, right: startWidth },
  collapsed: { left: false, right: false },
};

/** The layout kept in this browser, or everything on the right at half the screen. */
export function readLayout(text: string | null): DockLayout {
  if (!text) return startLayout;
  try {
    const kept = JSON.parse(text) as Partial<DockLayout>;
    const sides = { ...startLayout.sides };
    const folded = { ...startLayout.folded };
    const widths = { ...startLayout.widths };
    const collapsed = { ...startLayout.collapsed };
    for (const section of dockSections) {
      const side = kept.sides?.[section];
      if (side === 'left' || side === 'right') sides[section] = side;
      if (typeof kept.folded?.[section] === 'boolean') folded[section] = kept.folded[section];
    }
    for (const side of dockSides) {
      const width = kept.widths?.[side];
      if (typeof width === 'number' && Number.isFinite(width)) widths[side] = clampWidth(width);
      if (typeof kept.collapsed?.[side] === 'boolean') collapsed[side] = kept.collapsed[side];
    }
    return { sides, folded, widths, collapsed };
  } catch {
    return startLayout;
  }
}

/**
 * The widths the columns are shown at: as chosen, made narrower together when both are there and
 * would leave the site less than its share.
 */
export function shownWidths(
  widths: Record<DockSide, number>,
  present: Record<DockSide, boolean>,
): Record<DockSide, number> {
  const left = present.left ? widths.left : 0;
  const right = present.right ? widths.right : 0;
  const room = 100 - minSite;
  const factor = left + right > room ? room / (left + right) : 1;
  return { left: left * factor, right: right * factor };
}

/** The column whose bottom right corner holds the button of the assistant: the right one if any. */
export function cornerSide(sides: Record<DockSection, DockSide>): DockSide {
  return dockSections.some((section) => sides[section] === 'right') ? 'right' : 'left';
}

interface DockState extends DockLayout {
  /** The section goes to the other side of the site. */
  move(section: DockSection): void;
  /** Every section goes to one side. */
  moveAll(side: DockSide): void;
  setFolded(section: DockSection, folded: boolean): void;
  setWidth(side: DockSide, width: number): void;
  setCollapsed(side: DockSide, collapsed: boolean): void;
}

const layoutOf = ({ sides, folded, widths, collapsed }: DockLayout): DockLayout => ({
  sides,
  folded,
  widths,
  collapsed,
});

/** Where the sections are, which are folded and how wide the columns are, kept in this browser. */
export const useDock = create<DockState>()((set, get) => {
  const change = (patch: Partial<DockLayout>) => {
    const next = { ...layoutOf(get()), ...patch };
    writeStorage(safeLocalStorage(), storageKey, JSON.stringify(next));
    set(patch);
  };
  return {
    ...readLayout(readStorage(safeLocalStorage(), storageKey)),
    move: (section) => {
      const { sides } = get();
      change({ sides: { ...sides, [section]: sides[section] === 'left' ? 'right' : 'left' } });
    },
    moveAll: (side) => {
      const sides = Object.fromEntries(dockSections.map((section) => [section, side])) as Record<
        DockSection,
        DockSide
      >;
      change({ sides, collapsed: { ...get().collapsed, [side]: false } });
    },
    setFolded: (section, isFolded) => change({ folded: { ...get().folded, [section]: isFolded } }),
    setWidth: (side, width) => change({ widths: { ...get().widths, [side]: clampWidth(width) } }),
    setCollapsed: (side, isCollapsed) =>
      change({ collapsed: { ...get().collapsed, [side]: isCollapsed } }),
  };
});
