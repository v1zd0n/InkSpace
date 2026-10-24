import { announce } from '@ssb/a11y';
import { type BlockCategory, registry } from '@ssb/blocks';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { blockLabels } from '../blockLabels';
import { useEditorStore } from '../editorStore';
import { movedText } from '../move/moveTexts';
import { insertPlace, libraryTypes, starterBlock } from './insertPlace';
import { SectionLibrary } from './SectionLibrary';

const categories: readonly BlockCategory[] = ['content', 'layout', 'structure'];

function LibraryItem({ type }: { type: string }) {
  const { t, i18n } = useTranslation();
  const descriptionId = useId();
  const nameId = useId();
  const labels = blockLabels(type, i18n.language);
  const name = labels?.name ?? type;

  const add = () => {
    const state = useEditorStore.getState();
    if (!state.page) return;
    const place = insertPlace(state.page, registry, type, state.selectedBlockId);
    if (!place) {
      announce(t('editor.library.noPlace', { name }));
      return;
    }
    const block = starterBlock(type);
    state.apply(
      [{ type: 'insert', parentId: place.parentId, index: place.index, block }],
      t('editor.library.history', { name }),
    );
    // The new block is selected, so its settings open and the next block goes after it.
    state.selectBlock(block.id);
    const page = useEditorStore.getState().page;
    if (page) announce(movedText(page, block.id, place, i18n.language, t, 'added'));
  };

  return (
    <li className="library__item">
      <button
        type="button"
        className="library__button"
        aria-labelledby={nameId}
        aria-describedby={descriptionId}
        onClick={add}
      >
        <span id={nameId} className="library__name">
          {name}
        </span>
        <span id={descriptionId} className="library__description">
          {labels?.description}
        </span>
      </button>
    </li>
  );
}

/**
 * Ready sections first, then the blocks people can add, grouped by kind. A click (or Enter) adds the block to the selected
 * block or after it, as one insert operation (one undo step), selects it and says where it went.
 */
export function BlockLibrary() {
  const { t } = useTranslation();
  const types = libraryTypes(registry);

  return (
    <div className="library">
      <p className="editor-panel__help">{t('editor.library.help')}</p>
      <SectionLibrary />
      {categories.map((category) => {
        const inCategory = types.filter((type) => registry.get(type)?.category === category);
        if (!inCategory.length) return null;
        return (
          <div key={category} className="library__group">
            <h3 className="library__title">{t(`editor.library.categories.${category}`)}</h3>
            <ul className="library__list">
              {inCategory.map((type) => (
                <LibraryItem key={type} type={type} />
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
