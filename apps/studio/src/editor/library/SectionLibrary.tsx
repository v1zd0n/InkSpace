import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorStore } from '../editorStore';
import { insertPlace } from './insertPlace';
import {
  buildSection,
  type SectionTemplateId,
  sectionTemplateIds,
  templateSketches,
} from './sectionTemplates';

/** The small drawing of a template, in the colours of the site's theme. */
function TemplateSketch({ id }: { id: SectionTemplateId }) {
  return (
    <svg className="section-sketch" viewBox="0 0 40 28" aria-hidden="true" focusable="false">
      <rect className="section-sketch__frame" x="0.5" y="0.5" width="39" height="27" rx="2" />
      {templateSketches[id].map(([x, y, width, height, kind]) => (
        <rect
          key={`${x}-${y}-${width}-${height}`}
          className={`section-sketch__${kind}`}
          x={x}
          y={y}
          width={width}
          height={height}
          rx="1"
        />
      ))}
    </svg>
  );
}

function TemplateItem({ id }: { id: SectionTemplateId }) {
  const { t } = useTranslation();
  const nameId = useId();
  const descriptionId = useId();
  const name = t(`editor.sections.names.${id}`);

  const add = () => {
    const state = useEditorStore.getState();
    if (!state.page) return;
    const place = insertPlace(state.page, registry, 'section', state.selectedBlockId);
    if (!place) {
      announce(t('editor.library.noPlace', { name }));
      return;
    }
    const block = buildSection(id, t, state.page);
    state.apply(
      [{ type: 'insert', parentId: place.parentId, index: place.index, block }],
      t('editor.library.history', { name }),
    );
    state.selectBlock(block.id);
    announce(t('editor.sections.added', { name }));
  };

  return (
    <li className="library__item">
      <button
        type="button"
        className="library__button section-template"
        aria-labelledby={nameId}
        aria-describedby={descriptionId}
        onClick={add}
      >
        <TemplateSketch id={id} />
        <span id={nameId} className="library__name">
          {name}
        </span>
        <span id={descriptionId} className="library__description">
          {t(`editor.sections.descriptions.${id}`)}
        </span>
      </button>
    </li>
  );
}

/**
 * Ready sections at the top of the library: a click (or Enter) puts a whole designed part of a
 * site on the page – one insert, one undo step – selects it and says so.
 */
export function SectionLibrary() {
  const { t } = useTranslation();
  const headingId = useId();
  return (
    <div className="library__group">
      <h3 id={headingId} className="library__title">
        {t('editor.sections.title')}
      </h3>
      <p className="editor-panel__help">{t('editor.sections.help')}</p>
      <ul className="library__list library__list--sections" aria-labelledby={headingId}>
        {sectionTemplateIds.map((id) => (
          <TemplateItem key={id} id={id} />
        ))}
      </ul>
    </div>
  );
}
