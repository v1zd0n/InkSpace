import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { findBlock } from '@ssb/schema';
import { useTranslation } from 'react-i18next';

import { useEditorStore } from '../editorStore';
import { layerLabel } from '../layers/layerRows';
import { type MoveProblem, moveOperation, moveProblem, type Place } from './moves';
import { movedText } from './moveTexts';

/**
 * Moves a block with one `move` operation (one undo step) after checking the place. Returns the
 * problem instead when the block cannot go there; nothing changes then. Says where the block
 * went unless `silent` (drag and drop has its own announcements).
 */
export function useMoveBlock() {
  const { t, i18n } = useTranslation();
  const apply = useEditorStore((state) => state.apply);

  return (id: string, place: Place, { silent = false } = {}): MoveProblem | null => {
    const page = useEditorStore.getState().page;
    const block = page ? findBlock(page, id)?.block : undefined;
    if (!page || !block) return { code: 'cannot-move' };
    const problem = moveProblem(page, registry, id, place);
    if (problem) return problem;

    apply(
      [moveOperation(id, place)],
      t('editor.history.move', { label: layerLabel(block, i18n.language, t) }),
    );
    const moved = useEditorStore.getState().page;
    if (!silent && moved) announce(movedText(moved, id, place, i18n.language, t));
    return null;
  };
}
