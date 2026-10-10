import {
  applyOps,
  type Breakpoint,
  findBlock,
  type Operation,
  type Page,
  previewWidths,
} from '@ssb/schema';
import { create } from 'zustand';

import type { SiteData } from '../api/pages';

export const devices = ['desktop', 'tablet', 'phone'] as const;
export type Device = (typeof devices)[number];

/** The breakpoint each preview device shows; style changes made in that view go there. */
export const deviceBreakpoints: Readonly<Record<Device, Breakpoint>> = {
  desktop: 'base',
  tablet: 'tablet',
  phone: 'mobile',
};

/** The device that shows each breakpoint (the reverse of deviceBreakpoints). */
export const breakpointDevices: Readonly<Record<Breakpoint, Device>> = {
  base: 'desktop',
  tablet: 'tablet',
  mobile: 'phone',
};

/** Preview width of each device in CSS pixels. */
export const deviceWidths: Readonly<Record<Device, number>> = {
  desktop: previewWidths.base,
  tablet: previewWidths.tablet,
  phone: previewWidths.mobile,
};

/** Preview height of each device in CSS pixels: a laptop screen, a tablet and a phone upright. */
export const deviceHeights: Readonly<Record<Device, number>> = {
  desktop: 800,
  tablet: 1024,
  phone: 844,
};

/** One undo step: operations applied together and the inverses that undo them, in undo order. */
export interface HistoryEntry {
  readonly ops: readonly Operation[];
  readonly inverses: readonly Operation[];
  /** What the step did, for "Undid: …" announcements. */
  readonly label: string;
}

export interface History {
  readonly past: readonly HistoryEntry[];
  readonly future: readonly HistoryEntry[];
}

export interface LoadedEditorPage {
  projectId: string;
  site: SiteData;
  page: Page;
  version: number;
}

interface EditorState {
  projectId: string | null;
  /** Settings, design tokens and pages of the open project. */
  site: SiteData | null;
  page: Page | null;
  /** Server version the local page is based on; saving operations needs it (A8). */
  pageVersion: number;
  selectedBlockId: string | null;
  /** Block under the pointer in the preview or the layers tree. */
  hoveredBlockId: string | null;
  device: Device;
  history: History;
  /** Opens a project; switching to another project starts with a clean state. */
  openProject(projectId: string): void;
  closeProject(): void;
  /** Shows a page loaded from the API. Page changes go through operations, never through this. */
  loadPage(loaded: LoadedEditorPage): void;
  /**
   * Changes the page with operations, as one undo step described by `label`. Throws
   * OperationError and changes nothing when an operation does not fit the page.
   */
  apply(ops: readonly Operation[], label: string): void;
  selectBlock(blockId: string | null): void;
  hoverBlock(blockId: string | null): void;
  setDevice(device: Device): void;
  reset(): void;
}

const emptyHistory: History = { past: [], future: [] };

const noProject = {
  projectId: null,
  site: null,
  page: null,
  pageVersion: 0,
  selectedBlockId: null,
  hoveredBlockId: null,
  history: emptyHistory,
} as const;

/** State of the project open in the editor: site, page, selection and undo history. */
export const useEditorStore = create<EditorState>()((set, get) => ({
  ...noProject,
  device: 'desktop',
  openProject: (projectId) => {
    if (get().projectId !== projectId) set({ ...noProject, projectId });
  },
  closeProject: () => set(noProject),
  loadPage: ({ projectId, site, page, version }) =>
    set({
      projectId,
      site,
      page,
      pageVersion: version,
      selectedBlockId: null,
      hoveredBlockId: null,
      history: emptyHistory,
    }),
  apply: (ops, label) => {
    const { page, history, selectedBlockId, hoveredBlockId } = get();
    if (!page || ops.length === 0) return;
    const { page: next, inverses } = applyOps(page, ops);
    const stillThere = (id: string | null) => (id && findBlock(next, id) ? id : null);
    set({
      page: next,
      history: { past: [...history.past, { ops, inverses, label }], future: [] },
      selectedBlockId: stillThere(selectedBlockId),
      hoveredBlockId: stillThere(hoveredBlockId),
    });
  },
  selectBlock: (selectedBlockId) => set({ selectedBlockId }),
  hoverBlock: (hoveredBlockId) => set({ hoveredBlockId }),
  setDevice: (device) => set({ device }),
  reset: () => set({ ...noProject, device: 'desktop' }),
}));

export const selectCanUndo = (state: EditorState) => state.history.past.length > 0;
export const selectCanRedo = (state: EditorState) => state.history.future.length > 0;
