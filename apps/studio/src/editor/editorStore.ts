import {
  applyOps,
  applySiteOps,
  type Breakpoint,
  findBlock,
  type Operation,
  type Page,
  previewWidths,
  type SiteOperation,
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

/**
 * One undo step: operations applied together and the inverses that undo them, in undo order.
 * Page steps change the open page; site steps change the whole site (the design tokens).
 */
export type HistoryEntry =
  | {
      readonly scope: 'page';
      readonly ops: readonly Operation[];
      readonly inverses: readonly Operation[];
      /** What the step did, for "Undid: …" announcements. */
      readonly label: string;
      /** When it was made (ms since 1970), for the time machine. */
      readonly at?: number;
    }
  | {
      readonly scope: 'site';
      readonly ops: readonly SiteOperation[];
      readonly inverses: readonly SiteOperation[];
      readonly label: string;
      readonly at?: number;
    };

export interface History {
  readonly past: readonly HistoryEntry[];
  readonly future: readonly HistoryEntry[];
}

/** Changes of the same group closer together than this (ms) are one undo step, e.g. typing. */
export const groupWindowMs = 1500;

export interface ApplyOptions {
  /**
   * Changes with the same group that follow each other within groupWindowMs become one undo
   * step: the letters typed into one field, the steps of one slider drag.
   */
  readonly group?: string;
}

export interface LoadedEditorPage {
  projectId: string;
  site: SiteData;
  page: Page;
  version: number;
  /** Server version of the site (design tokens); saving site operations needs it. */
  siteVersion?: number;
}

interface EditorData {
  projectId: string | null;
  /** Settings, design tokens and pages of the open project. */
  site: SiteData | null;
  page: Page | null;
  /** Server version the local page is based on; saving operations needs it. */
  pageVersion: number;
  /** Server version the local site (design tokens) is based on. */
  siteVersion: number;
  /** Operations applied to the page (also by undo and redo) that are not saved yet, in order. */
  pending: readonly Operation[];
  /** The same for site operations. */
  sitePending: readonly SiteOperation[];
  selectedBlockId: string | null;
  /** Block under the pointer in the preview or the layers tree. */
  hoveredBlockId: string | null;
  device: Device;
  history: History;
  /** The group of the last change and when it was made; only that step can still grow. */
  lastGroup: { readonly key: string; readonly at: number } | null;
}

interface EditorState extends EditorData {
  /** Opens a project; switching to another project starts with a clean state. */
  openProject(projectId: string): void;
  closeProject(): void;
  /** Shows a page loaded from the API. Page changes go through operations, never through this. */
  loadPage(loaded: LoadedEditorPage): void;
  /**
   * Changes the page with operations, as one undo step described by `label` (or as part of the
   * last step, see ApplyOptions.group). Throws OperationError and changes nothing when an
   * operation does not fit the page.
   */
  apply(ops: readonly Operation[], label: string, options?: ApplyOptions): void;
  /** Shows a site loaded from the API (after a conflict); unsaved site changes are dropped. */
  loadSite(site: SiteData, version: number): void;
  /** Changes the site (design tokens) with site operations, one undo step like apply(). */
  applySite(ops: readonly SiteOperation[], label: string, options?: ApplyOptions): void;
  /** Undoes the last step and returns it, or null when there is nothing to undo. */
  undo(): HistoryEntry | null;
  /** Redoes the last undone step and returns it, or null when there is nothing to redo. */
  redo(): HistoryEntry | null;
  /** The first `count` pending operations were saved; the page is now at `version`. */
  markSaved(count: number, version: number): void;
  /** The first `count` pending site operations were saved; the site is now at `version`. */
  markSiteSaved(count: number, version: number): void;
  /**
   * Applies operations that were made earlier but never saved (kept offline), without adding
   * an undo step. Throws OperationError and changes nothing when they do not fit the page.
   */
  restorePending(ops: readonly Operation[]): void;
  /** The same for site operations kept offline. */
  restoreSitePending(ops: readonly SiteOperation[]): void;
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
  siteVersion: 0,
  pending: [],
  sitePending: [],
  selectedBlockId: null,
  hoveredBlockId: null,
  history: emptyHistory,
  lastGroup: null,
} as const;

/** The selection and hover, without blocks that are gone from the page. */
function keepExisting(
  page: Page,
  ids: { selectedBlockId: string | null; hoveredBlockId: string | null },
) {
  const stillThere = (id: string | null) => (id && findBlock(page, id) ? id : null);
  return {
    selectedBlockId: stillThere(ids.selectedBlockId),
    hoveredBlockId: stillThere(ids.hoveredBlockId),
  };
}

/** The history after a new change: a new step, or the last step grown (see ApplyOptions). */
function recordStep(state: EditorData, step: HistoryEntry, group: string | undefined) {
  const now = Date.now();
  const last = state.history.past.at(-1);
  const grows =
    last !== undefined &&
    last.scope === step.scope &&
    group !== undefined &&
    state.lastGroup?.key === group &&
    now - state.lastGroup.at <= groupWindowMs;
  const merged = (
    grows
      ? {
          scope: step.scope,
          ops: [...last.ops, ...step.ops],
          inverses: [...step.inverses, ...last.inverses],
          label: last.label,
          at: now,
        }
      : { ...step, at: now }
  ) as HistoryEntry;
  return {
    history: {
      past: grows ? [...state.history.past.slice(0, -1), merged] : [...state.history.past, merged],
      future: [],
    },
    lastGroup: group === undefined ? null : { key: group, at: now },
  };
}

/** Applies the operations of a step (forward or back) and keeps them as unsaved. */
function applyStep(
  state: EditorData,
  scope: HistoryEntry['scope'],
  ops: readonly (Operation | SiteOperation)[],
): Partial<EditorData> {
  if (scope === 'site') {
    if (!state.site) return {};
    const siteOps = ops as readonly SiteOperation[];
    const { tokens } = applySiteOps(state.site.tokens, siteOps);
    return { site: { ...state.site, tokens }, sitePending: [...state.sitePending, ...siteOps] };
  }
  if (!state.page) return {};
  const pageOps = ops as readonly Operation[];
  const { page } = applyOps(state.page, pageOps);
  return { page, pending: [...state.pending, ...pageOps], ...keepExisting(page, state) };
}

/** State of the project open in the editor: site, page, selection, undo history and saving. */
export const useEditorStore = create<EditorState>()((set, get) => ({
  ...noProject,
  device: 'desktop',
  openProject: (projectId) => {
    if (get().projectId !== projectId) set({ ...noProject, projectId });
  },
  closeProject: () => set(noProject),
  loadPage: ({ projectId, site, page, version, siteVersion }) =>
    set((state) => {
      // Unsaved site changes stay when another page of the same project opens.
      const keepSite = state.projectId === projectId && state.sitePending.length > 0;
      return {
        projectId,
        site: keepSite && state.site ? { ...site, tokens: state.site.tokens } : site,
        page,
        pageVersion: version,
        siteVersion: keepSite ? state.siteVersion : (siteVersion ?? 0),
        pending: [],
        sitePending: keepSite ? state.sitePending : [],
        selectedBlockId: null,
        hoveredBlockId: null,
        history: emptyHistory,
        lastGroup: null,
      };
    }),
  loadSite: (site, version) =>
    set((state) => ({
      site,
      siteVersion: version,
      sitePending: [],
      // Site steps in the history belong to the old version.
      history: {
        past: state.history.past.filter((step) => step.scope !== 'site'),
        future: state.history.future.filter((step) => step.scope !== 'site'),
      },
    })),
  apply: (ops, label, { group } = {}) => {
    const state = get();
    if (!state.page || ops.length === 0) return;
    const { page: next, inverses } = applyOps(state.page, ops);
    set({
      page: next,
      pending: [...state.pending, ...ops],
      ...recordStep(state, { scope: 'page', ops, inverses, label }, group),
      ...keepExisting(next, state),
    });
  },
  applySite: (ops, label, { group } = {}) => {
    const state = get();
    if (!state.site || ops.length === 0) return;
    const { tokens, inverses } = applySiteOps(state.site.tokens, ops);
    set({
      site: { ...state.site, tokens },
      sitePending: [...state.sitePending, ...ops],
      ...recordStep(state, { scope: 'site', ops, inverses, label }, group),
    });
  },
  undo: () => {
    const state = get();
    const step = state.history.past.at(-1);
    if (!step) return null;
    set({
      ...applyStep(state, step.scope, step.inverses),
      history: { past: state.history.past.slice(0, -1), future: [...state.history.future, step] },
      lastGroup: null,
    });
    return step;
  },
  redo: () => {
    const state = get();
    const step = state.history.future.at(-1);
    if (!step) return null;
    set({
      ...applyStep(state, step.scope, step.ops),
      history: { past: [...state.history.past, step], future: state.history.future.slice(0, -1) },
      lastGroup: null,
    });
    return step;
  },
  markSaved: (count, version) =>
    set((state) => ({ pending: state.pending.slice(count), pageVersion: version })),
  markSiteSaved: (count, version) =>
    set((state) => ({ sitePending: state.sitePending.slice(count), siteVersion: version })),
  restorePending: (ops) => {
    const state = get();
    if (ops.length) set(applyStep(state, 'page', ops));
  },
  restoreSitePending: (ops) => {
    const state = get();
    if (ops.length) set(applyStep(state, 'site', ops));
  },
  selectBlock: (selectedBlockId) => set({ selectedBlockId }),
  hoverBlock: (hoveredBlockId) => set({ hoveredBlockId }),
  setDevice: (device) => set({ device }),
  reset: () => set({ ...noProject, device: 'desktop' }),
}));

export const selectCanUndo = (state: EditorState) => state.history.past.length > 0;
export const selectCanRedo = (state: EditorState) => state.history.future.length > 0;
