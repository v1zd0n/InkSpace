import { useTranslation } from 'react-i18next';

import { selectCanRedo, selectCanUndo, useEditorStore } from './editorStore';
import { useHistoryActions } from './useHistory';

/**
 * Undo and redo buttons. Without a step to undo or redo they stay focusable (aria-disabled)
 * and say so when pressed, so focus is not lost after the last undo.
 */
export function HistoryControls() {
  const { t } = useTranslation();
  const canUndo = useEditorStore(selectCanUndo);
  const canRedo = useEditorStore(selectCanRedo);
  const { undo, redo } = useHistoryActions();

  return (
    <div role="group" aria-label={t('editor.historyLabel')} className="button-group">
      <button
        type="button"
        className="button"
        aria-disabled={canUndo ? undefined : true}
        aria-keyshortcuts="Control+Z Meta+Z"
        onClick={undo}
      >
        {t('editor.undo')}
      </button>
      <button
        type="button"
        className="button"
        aria-disabled={canRedo ? undefined : true}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
        onClick={redo}
      >
        {t('editor.redo')}
      </button>
    </div>
  );
}
