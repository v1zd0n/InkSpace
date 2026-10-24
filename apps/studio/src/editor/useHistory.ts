import { announce } from '@ssb/a11y';
import { useEffect, useEffectEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorStore } from './editorStore';

/** Undo and redo that say what they did ("Отменено: …") or that there was nothing to do. */
export function useHistoryActions() {
  const { t } = useTranslation();
  return {
    undo: () => {
      const step = useEditorStore.getState().undo();
      announce(
        step
          ? t('editor.history.undone', { label: step.label })
          : t('editor.history.nothingToUndo'),
      );
    },
    redo: () => {
      const step = useEditorStore.getState().redo();
      announce(
        step
          ? t('editor.history.redone', { label: step.label })
          : t('editor.history.nothingToRedo'),
      );
    },
  };
}

/** Which history action a key press asks for: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z or Ctrl+Y. */
export function historyShortcut(
  event: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>,
): 'undo' | 'redo' | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  // The key's place, not its letter: Ctrl+Z works with the Bulgarian keyboard layout too.
  if (event.code === 'KeyZ') return event.shiftKey ? 'redo' : 'undo';
  if (event.code === 'KeyY' && event.ctrlKey && !event.shiftKey) return 'redo';
  return null;
}

/**
 * The undo and redo shortcuts anywhere in the editor, also in the settings fields (the step
 * undone is the editor's, e.g. a whole word typed). Not while a dialog is open, and not while
 * `enabled` is false (the sketch and the painting have histories of their own).
 */
export function useHistoryShortcuts(enabled = true) {
  const { undo, redo } = useHistoryActions();
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const action = historyShortcut(event);
    if (!enabled || !action || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    if (action === 'undo') undo();
    else redo();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
