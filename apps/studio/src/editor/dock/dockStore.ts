import { create } from 'zustand';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';
import type { EditorMode } from '../editorMode';

/**
 * The parts beside the site, in the order of their buttons: the three ways of working on it –
 * painting first, the simplest, then the sketch and the blocks – with painting by hand, camera
 * and voice right after painting, and the settings.
 */
export const dockSections = ['paint', 'live', 'sketch', 'blocks', 'settings'] as const;
export type DockSection = (typeof dockSections)[number];

/** The way of working a section opens: painting by hand and voice is painting; none for the settings. */
export function modeOf(section: DockSection): EditorMode | null {
  if (section === 'settings') return null;
  return section === 'live' ? 'paint' : section;
}
export type DockSide = 'left' | 'right';
export const dockSides: readonly DockSide[] = ['left', 'right'];

/** How wide a column of sections may be, in percent of the editor's width. */
export const minWidth = 15;
export const maxWidth = 80;
/** The site in the middle keeps at least this much of the width. */
export const minSite = 20;
/** Keep the canvas prominent while leaving room for a rail and its tools. */
export const startWidth = 24;

export interface DockLayout {
  /** Which side of the site each section is on. */
  sides: Record<DockSection, DockSide>;
  /** The section open in each column: one at a time, beside the column of their buttons. */
  open: Record<DockSide, DockSection>;
  /** How wide each column is, in percent of the editor's width. */
  widths: Record<DockSide, number>;
  /** Columns folded to their buttons alone. */
  collapsed: Record<DockSide, boolean>;
}

/**
 * Where the layout is kept. A new name when the layout every new visitor finds changes, so
 * everyone starts once from the new one (the old key is left behind).
 */
const storageKey = 'ssb.editor.dock.v2';

const clampWidth = (value: number) => Math.min(maxWidth, Math.max(minWidth, Math.round(value)));

const startLayout: DockLayout = {
  // The ways of working on the left; the settings on the right, where "Заедно" and the snail are.
  sides: { paint: 'left', live: 'left', sketch: 'left', blocks: 'left', settings: 'right' },
  open: { left: 'paint', right: 'paint' },
  widths: { left: startWidth, right: startWidth },
  collapsed: { left: false, right: false },
};

const isSection = (value: unknown): value is DockSection =>
  dockSections.includes(value as DockSection);

/** The layout kept in this browser, or everything on the right at half the screen. */
export function readLayout(text: string | null): DockLayout {
  if (!text) return startLayout;
  try {
    const kept = JSON.parse(text) as Partial<DockLayout>;
    const sides = { ...startLayout.sides };
    const open = { ...startLayout.open };
    const widths = { ...startLayout.widths };
    const collapsed = { ...startLayout.collapsed };
    for (const section of dockSections) {
      const side = kept.sides?.[section];
      if (side === 'left' || side === 'right') sides[section] = side;
    }
    for (const side of dockSides) {
      if (isSection(kept.open?.[side])) open[side] = kept.open[side];
      const width = kept.widths?.[side];
      if (typeof width === 'number' && Number.isFinite(width)) widths[side] = clampWidth(width);
      if (typeof kept.collapsed?.[side] === 'boolean') collapsed[side] = kept.collapsed[side];
    }
    return { sides, open, widths, collapsed };
  } catch {
    return startLayout;
  }
}

/** The section a column shows: its open one when that is on this side, else its first. */
export function shownSection(
  layout: Pick<DockLayout, 'sides' | 'open'>,
  side: DockSide,
): DockSection | null {
  const here = dockSections.filter((section) => layout.sides[section] === side);
  if (here.length === 0) return null;
  return here.includes(layout.open[side]) ? layout.open[side] : here[0]!;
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

/** The column whose bottom corner holds the button of the assistant: the right one if any. */
export function cornerSide(sides: Record<DockSection, DockSide>): DockSide {
  return dockSections.some((section) => sides[section] === 'right') ? 'right' : 'left';
}

interface DockState extends DockLayout {
  /**
   * The way of working the sections last followed (not kept): a new one opens its section once,
   * and the section people opened stays while it does not change.
   */
  followed: DockSection | null;
  /** Opens the section of a way of working when it is a new one. */
  follow(section: DockSection): void;
  /** Back to how a new visitor finds it (for the tests). */
  reset(): void;
  /** The section goes to the other side of the site, and is open there. */
  move(section: DockSection): void;
  /** Every section goes to one side. */
  moveAll(side: DockSide): void;
  /** The section is the one open in its column. */
  show(section: DockSection): void;
  setWidth(side: DockSide, width: number): void;
  setCollapsed(side: DockSide, collapsed: boolean): void;
}

const layoutOf = ({ sides, open, widths, collapsed }: DockLayout): DockLayout => ({
  sides,
  open,
  widths,
  collapsed,
});

/** Where the sections are, which one is open in each column and how wide they are, kept here. */
export const useDock = create<DockState>()((set, get) => {
  const change = (patch: Partial<DockLayout>) => {
    const next = { ...layoutOf(get()), ...patch };
    writeStorage(safeLocalStorage(), storageKey, JSON.stringify(next));
    set(patch);
  };
  return {
    ...readLayout(readStorage(safeLocalStorage(), storageKey)),
    followed: null,
    follow: (section) => {
      if (get().followed === section) return;
      set({ followed: section });
      get().show(section);
    },
    reset: () => set({ ...startLayout, followed: null }),
    move: (section) => {
      const { sides, open } = get();
      const to: DockSide = sides[section] === 'left' ? 'right' : 'left';
      change({ sides: { ...sides, [section]: to }, open: { ...open, [to]: section } });
    },
    moveAll: (side) => {
      const { open } = get();
      const shown = shownSection({ sides: get().sides, open }, side === 'left' ? 'right' : 'left');
      const sides = Object.fromEntries(dockSections.map((section) => [section, side])) as Record<
        DockSection,
        DockSide
      >;
      change({
        sides,
        open: { ...open, [side]: shown ?? open[side] },
        collapsed: { ...get().collapsed, [side]: false },
      });
    },
    show: (section) => {
      const { sides, open } = get();
      if (open[sides[section]] === section) return;
      change({ open: { ...open, [sides[section]]: section } });
    },
    setWidth: (side, width) => change({ widths: { ...get().widths, [side]: clampWidth(width) } }),
    setCollapsed: (side, isCollapsed) =>
      change({ collapsed: { ...get().collapsed, [side]: isCollapsed } }),
  };
});
