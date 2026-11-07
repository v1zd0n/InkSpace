import { create } from 'zustand';

import { readStorage, safeLocalStorage, writeStorage } from '../utils/storage';
import { editorModes, type EditorMode, startMode } from './editorMode';

/** How big the editor is drawn: its sizes in rem, at a share of the rest of the studio. */
export const editorSizes = ['small', 'medium', 'large'] as const;
export type EditorSize = (typeof editorSizes)[number];

/** The size of the editor's text (and everything in rem) for each choice, in % of 16 px. */
export const sizePercent: Record<EditorSize, number> = { small: 75, medium: 87.5, large: 100 };

/** How people like the editor, kept in this browser (not with the site). */
export interface EditorPrefs {
  size: EditorSize;
  /** The way of working the editor opens in when the address names none. */
  start: EditorMode;
  /** A sentence under the tools that says what the chosen one does. */
  hints: boolean;
}

const storageKey = 'ssb.editor.prefs';

export const defaultPrefs: EditorPrefs = { size: 'small', start: startMode, hints: true };

/** The preferences kept in the browser; anything missing or broken is the default. */
export function readPrefs(text: string | null): EditorPrefs {
  if (!text) return defaultPrefs;
  try {
    const kept = JSON.parse(text) as Partial<EditorPrefs>;
    return {
      size: editorSizes.includes(kept.size as EditorSize) ? kept.size! : defaultPrefs.size,
      start: editorModes.includes(kept.start as EditorMode) ? kept.start! : defaultPrefs.start,
      hints: typeof kept.hints === 'boolean' ? kept.hints : defaultPrefs.hints,
    };
  } catch {
    return defaultPrefs;
  }
}

interface PrefsState extends EditorPrefs {
  change(patch: Partial<EditorPrefs>): void;
  /** Back to the defaults (for the tests). */
  reset(): void;
}

export const useEditorPrefs = create<PrefsState>()((set, get) => ({
  ...readPrefs(readStorage(safeLocalStorage(), storageKey)),
  change: (patch) => {
    const { size, start, hints } = { ...get(), ...patch };
    writeStorage(safeLocalStorage(), storageKey, JSON.stringify({ size, start, hints }));
    set(patch);
  },
  reset: () => set(defaultPrefs),
}));
