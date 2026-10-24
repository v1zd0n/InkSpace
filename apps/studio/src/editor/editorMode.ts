import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/**
 * The ways of working on a page in the editor: arranging its blocks, and sketching it (the
 * sketch becomes blocks).
 */
export const editorModes = ['blocks', 'sketch'] as const;
export type EditorMode = (typeof editorModes)[number];

/** The mode an address asks for (`?mode=`); anything else is the blocks. */
export function modeFromSearch(value: string | null): EditorMode {
  return editorModes.find((mode) => mode === value) ?? 'blocks';
}

/**
 * The editor's mode, kept in the address so a link or a reload opens the same one. Changing it
 * replaces the address: the back button still leaves the editor.
 */
export function useEditorMode(): [EditorMode, (mode: EditorMode) => void] {
  const [params, setParams] = useSearchParams();
  const mode = modeFromSearch(params.get('mode'));
  const setMode = useCallback(
    (next: EditorMode) => {
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          if (next === 'blocks') updated.delete('mode');
          else updated.set('mode', next);
          return updated;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return [mode, setMode];
}
