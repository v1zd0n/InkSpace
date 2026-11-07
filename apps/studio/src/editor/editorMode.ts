import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';

/**
 * The three ways of working on a page in the editor: arranging its blocks, sketching it (the
 * sketch becomes blocks) and painting pictures for it (they become images of the site).
 */
export const editorModes = ['blocks', 'sketch', 'paint'] as const;
export type EditorMode = (typeof editorModes)[number];

/** The mode the editor opens in: painting, the simplest way to start. */
export const startMode: EditorMode = 'paint';

/**
 * The mode an address asks for (`?mode=`); anything else is the one it opens in (`start`, which
 * people may choose; painting unless they did).
 */
export function modeFromSearch(value: string | null, start: EditorMode = startMode): EditorMode {
  return editorModes.find((mode) => mode === value) ?? start;
}

/**
 * The editor's mode, kept in the address so a link or a reload opens the same one. Changing it
 * shows the new mode at once and replaces the address (the router updates it a moment later);
 * the back button still leaves the editor, and an address changed from outside wins.
 */
export function useEditorMode(
  start: EditorMode = startMode,
): [EditorMode, (mode: EditorMode) => void] {
  const [params, setParams] = useSearchParams();
  const fromAddress = modeFromSearch(params.get('mode'), start);
  const [mode, setLocalMode] = useState(fromAddress);
  const [seen, setSeen] = useState(fromAddress);
  if (seen !== fromAddress) {
    setSeen(fromAddress);
    setLocalMode(fromAddress);
  }
  const setMode = useCallback(
    (next: EditorMode) => {
      setLocalMode(next);
      setParams(
        (current) => {
          const updated = new URLSearchParams(current);
          if (next === start) updated.delete('mode');
          else updated.set('mode', next);
          return updated;
        },
        { replace: true },
      );
    },
    [setParams, start],
  );
  return [mode, setMode];
}
