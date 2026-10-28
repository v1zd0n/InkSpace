import { Redo2, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { selectCanRedo, selectCanUndo, useEditorStore } from './editorStore';
import { TimeMachineButton } from './TimeMachine';
import { useHistoryActions } from './useHistory';
import { DrawnIcon } from '../art/DrawnIcon';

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
        className="button button--small"
        aria-disabled={canUndo ? undefined : true}
        aria-keyshortcuts="Control+Z Meta+Z"
        title={t('editor.undo')}
        onClick={undo}
      >
        <DrawnIcon name="undo" icon={Undo2} />
        <span className="button__text">{t('editor.undo')}</span>
      </button>
      <button
        type="button"
        className="button button--small"
        aria-disabled={canRedo ? undefined : true}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
        title={t('editor.redo')}
        onClick={redo}
      >
        <DrawnIcon name="redo" icon={Redo2} />
        <span className="button__text">{t('editor.redo')}</span>
      </button>
      <TimeMachineButton />
    </div>
  );
}
