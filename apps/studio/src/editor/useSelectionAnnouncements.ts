import { announce } from '@ssb/a11y';
import { findBlock } from '@ssb/schema';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorStore } from './editorStore';
import { layerLabel } from './layers/layerRows';

/**
 * Says which block got selected, wherever it was selected (layers tree or preview), e.g.
 * "Избрано: Заглавие, ниво 1: Моята история". Focus does not move.
 */
export function useSelectionAnnouncements(): void {
  const { t, i18n } = useTranslation();

  useEffect(
    () =>
      useEditorStore.subscribe((state, previous) => {
        const id = state.selectedBlockId;
        if (!id || id === previous.selectedBlockId || !state.page) return;
        const block = findBlock(state.page, id)?.block;
        if (block)
          announce(t('editor.announce.selected', { label: layerLabel(block, i18n.language, t) }));
      }),
    [t, i18n.language],
  );
}
