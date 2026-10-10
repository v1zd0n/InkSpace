import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { mainContentId } from '../components/SkipLink';
import { Tabs } from '../components/Tabs';
import { deviceWidths, useEditorStore } from './editorStore';

/** Left panel: the layers tree (A3) and the block library. */
export function BlocksPanel() {
  const { t } = useTranslation();
  const headingId = useId();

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
            content: <p className="empty-state">{t('editor.layersEmpty')}</p>,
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

/** Centre: the page preview (A2), as wide as the chosen device. */
export function PreviewArea() {
  const { t } = useTranslation();
  const device = useEditorStore((state) => state.device);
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
        <p className="empty-state">{t('editor.previewEmpty')}</p>
      </div>
    </main>
  );
}

/** Right panel: settings of the selected block (A4). */
export function SettingsPanel() {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <aside aria-labelledby={headingId} className="editor-panel editor-panel--settings">
      <h2 id={headingId} className="editor-panel__title">
        {t('editor.settings')}
      </h2>
      <p className="empty-state">{t('editor.settingsEmpty')}</p>
    </aside>
  );
}
