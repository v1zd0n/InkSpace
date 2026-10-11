import { announce } from '@ssb/a11y';
import { findBlock } from '@ssb/schema';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorStore } from '../editorStore';
import { type Step, stepPlace } from './moves';
import { problemText } from './moveTexts';
import { MoveToDialog } from './MoveToDialog';
import { useMoveBlock } from './useMoveBlock';

/**
 * Buttons that move the selected block without dragging (WCAG 2.5.7): up, down and "Move to…".
 * A button that cannot act stays focusable (aria-disabled) and says why when pressed, so focus
 * is never lost after the last possible move.
 */
export function MoveControls() {
  const { t, i18n } = useTranslation();
  const page = useEditorStore((state) => state.page);
  const selectedId = useEditorStore((state) => state.selectedBlockId);
  const move = useMoveBlock();
  const [dialogOpen, setDialogOpen] = useState(false);

  const selected = page && selectedId ? findBlock(page, selectedId) : undefined;
  const movable = Boolean(selected?.parent);
  const placeFor = (step: Step) =>
    page && selectedId && movable ? stepPlace(page, selectedId, step) : null;

  const stepButton = (step: 'up' | 'down') => {
    const place = placeFor(step);
    return (
      <button
        type="button"
        className="button button--small"
        aria-disabled={place ? undefined : true}
        onClick={() => {
          if (!selectedId || !movable) {
            announce(t('editor.move.selectFirst'));
            return;
          }
          if (!place) {
            announce(t(`editor.move.noStep.${step}`));
            return;
          }
          const problem = move(selectedId, place);
          if (problem) announce(problemText(problem, i18n.language, t));
        }}
      >
        {t(`editor.move.${step}`)}
      </button>
    );
  };

  const up = stepButton('up');
  const down = stepButton('down');

  return (
    <div role="group" aria-label={t('editor.move.controls')} className="move-controls">
      {up}
      {down}
      <button
        type="button"
        className="button button--small"
        aria-disabled={movable ? undefined : true}
        aria-haspopup="dialog"
        onClick={() => {
          if (movable) setDialogOpen(true);
          else announce(t('editor.move.selectFirst'));
        }}
      >
        {t('editor.move.to')}
      </button>
      {selectedId && movable && (
        <MoveToDialog open={dialogOpen} blockId={selectedId} onClose={() => setDialogOpen(false)} />
      )}
    </div>
  );
}
