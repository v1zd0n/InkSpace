import { useTranslation } from 'react-i18next';

import { selectCanRedo, selectCanUndo, useEditorStore } from './editorStore';

/** Undo and redo. They are disabled while there is nothing to undo or redo (A8 fills the history). */
export function HistoryControls() {
  const { t } = useTranslation();
  const canUndo = useEditorStore(selectCanUndo);
  const canRedo = useEditorStore(selectCanRedo);

  return (
    <div role="group" aria-label={t('editor.historyLabel')} className="button-group">
      <button type="button" className="button" disabled={!canUndo}>
        {t('editor.undo')}
      </button>
      <button type="button" className="button" disabled={!canRedo}>
        {t('editor.redo')}
      </button>
    </div>
  );
}
