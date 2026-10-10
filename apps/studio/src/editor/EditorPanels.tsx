import { findBlock } from '@ssb/schema';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { mainContentId } from '../components/SkipLink';
import { Tabs } from '../components/Tabs';
import { blockName } from './blockLabels';
import { deviceWidths, useEditorStore } from './editorStore';
import { LayersTree } from './layers/LayersTree';
import { MoveControls } from './move/MoveControls';
import { PreviewFrame } from './preview/PreviewFrame';
import { PropertiesPanel } from './properties/PropertiesPanel';

/** Left panel: the layers tree (A3) and the block library. */
export function BlocksPanel() {
  const { t } = useTranslation();
  const headingId = useId();
  const hasBlocks = useEditorStore((state) => (state.page?.root.children.length ?? 0) > 0);

  return (
    <aside aria-labelledby={headingId} className="editor-panel editor-panel--blocks">
      <h2 id={headingId} className="editor-panel__title">
        {t('editor.blocksPanel')}
      </h2>
      <Tabs
        labelledBy={headingId}
        tabs={[
          {
            id: 'layers',
            label: t('editor.tabs.layers'),
            content: hasBlocks ? (
              <>
                <MoveControls />
                <LayersTree />
                <p className="editor-panel__help">{t('editor.layers.help')}</p>
              </>
            ) : (
              <p className="empty-state">{t('editor.layersEmpty')}</p>
            ),
          },
          {
            id: 'add-block',
            label: t('editor.tabs.addBlock'),
            content: <p className="empty-state">{t('editor.addBlockEmpty')}</p>,
          },
        ]}
      />
    </aside>
  );
}

/** Centre: the live preview of the page, as wide as the chosen device. */
export function PreviewArea() {
  const { t } = useTranslation();
  const device = useEditorStore((state) => state.device);
  const page = useEditorStore((state) => state.page);
  const site = useEditorStore((state) => state.site);
  const headingId = useId();

  return (
    <main id={mainContentId} tabIndex={-1} aria-labelledby={headingId} className="editor-preview">
      <h2 id={headingId} className="visually-hidden">
        {t('editor.preview')}
      </h2>
      <div
        className="editor-preview__frame"
        data-device={device}
        style={{ maxWidth: `${deviceWidths[device]}px` }}
      >
        {page && site ? (
          <PreviewFrame page={page} site={site} />
        ) : (
          <p className="empty-state">{t('editor.previewEmpty')}</p>
        )}
      </div>
    </main>
  );
}

/** Right panel: settings of the selected block, generated from its definition (A4). */
export function SettingsPanel() {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const page = useEditorStore((state) => state.page);
  const selectedId = useEditorStore((state) => state.selectedBlockId);
  const selected = page && selectedId ? findBlock(page, selectedId)?.block : undefined;

  return (
    <aside aria-labelledby={headingId} className="editor-panel editor-panel--settings">
      <h2 id={headingId} className="editor-panel__title">
        {t('editor.settings')}
      </h2>
      {selected ? (
        <>
          <p className="properties__selected">
            {t('editor.selectedBlock', { name: blockName(selected, i18n.language) })}
          </p>
          {/* A fresh panel per block, so nothing typed for one block shows on another. */}
          <PropertiesPanel key={selected.id} block={selected} />
        </>
      ) : (
        <p className="empty-state">{t('editor.settingsEmpty')}</p>
      )}
    </aside>
  );
}
