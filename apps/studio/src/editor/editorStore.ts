import { create } from 'zustand';

export const devices = ['desktop', 'tablet', 'phone'] as const;
export type Device = (typeof devices)[number];

/** Preview width of each device in CSS pixels. */
export const deviceWidths: Readonly<Record<Device, number>> = {
  desktop: 1280,
  tablet: 768,
  phone: 390,
};

/**
 * The page being edited. Its format (the block tree) is defined by @ssb/schema; until that
 * lands the editor keeps the page as plain JSON and never changes it directly.
 */
export type PageJson = Readonly<Record<string, unknown>>;

/** One undoable change: an operation and its inverse. Task A8 fills the history. */
export interface HistoryEntry {
  readonly op: unknown;
  readonly inverse: unknown;
}

export interface History {
  readonly past: readonly HistoryEntry[];
  readonly future: readonly HistoryEntry[];
}

interface EditorState {
  projectId: string | null;
  page: PageJson | null;
  selectedBlockId: string | null;
  device: Device;
  history: History;
  /** Opens a project; switching to another project starts with a clean state. */
  openProject(projectId: string): void;
  closeProject(): void;
  /** Shows a page loaded from the API. Page changes go through operations, never through this. */
  loadPage(page: PageJson): void;
  selectBlock(blockId: string | null): void;
  setDevice(device: Device): void;
  reset(): void;
}

const emptyHistory: History = { past: [], future: [] };

const noProject = {
  projectId: null,
  page: null,
  selectedBlockId: null,
  history: emptyHistory,
} as const;

/** State of the project open in the editor: page, selection and undo history. */
export const useEditorStore = create<EditorState>()((set, get) => ({
  ...noProject,
  device: 'desktop',
  openProject: (projectId) => {
    if (get().projectId !== projectId) set({ ...noProject, projectId });
  },
  closeProject: () => set(noProject),
  loadPage: (page) => set({ page, selectedBlockId: null, history: emptyHistory }),
  selectBlock: (selectedBlockId) => set({ selectedBlockId }),
  setDevice: (device) => set({ device }),
  reset: () => set({ ...noProject, device: 'desktop' }),
}));

export const selectCanUndo = (state: EditorState) => state.history.past.length > 0;
export const selectCanRedo = (state: EditorState) => state.history.future.length > 0;
