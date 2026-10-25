import { Download, Save } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { SiteSaveState } from './useSiteSurface';

/** What painting over the site needs beside the painting: keeping it in the site, and a copy. */
export function SiteSide({
  ready,
  dirty,
  saveState,
  outside,
  onSave,
  onDownload,
}: {
  ready: boolean;
  dirty: boolean;
  saveState: SiteSaveState;
  outside: boolean;
  onSave(): void;
  onDownload(): void;
}) {
  const { t } = useTranslation();
  const helpId = useId();
  const status = !ready
    ? t('paint.site.loading')
    : saveState === 'saving'
      ? t('paint.site.saving')
      : saveState === 'failed'
        ? t('paint.site.saveFailed')
        : dirty
          ? t('paint.site.unsaved')
          : t('paint.site.allSaved');

  return (
    <div className="paint-side site-side">
      <section className="paint-side__group paint-side__site" aria-label={t('paint.side.site')}>
        <button
          type="button"
          className="button button--primary button--large"
          aria-describedby={helpId}
          disabled={!ready || saveState === 'saving'}
          onClick={onSave}
        >
          <Save className="icon" aria-hidden="true" />
          {t('paint.site.save')}
        </button>
        <p className="site-side__status" data-state={dirty ? 'unsaved' : saveState}>
          {status}
        </p>
        {outside && <p className="site-side__warning">{t('paint.site.outside')}</p>}
        <p id={helpId} className="paint-side__help">
          {t('paint.site.help')}
        </p>
      </section>
      <section className="paint-side__group" aria-label={t('paint.side.painting')}>
        <p className="paint-side__help">{t('paint.site.gapsHelp')}</p>
        <button type="button" className="button" disabled={!ready} onClick={onDownload}>
          <Download className="icon" aria-hidden="true" />
          {t('paint.site.download')}
        </button>
      </section>
    </div>
  );
}
