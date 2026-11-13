import { announce } from '@ssb/a11y';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { downloadSite } from '../../api/projects';
import { PanelPart } from '../parts';

/** Hands a file to the browser to save, as a link with `download` would. */
export function saveFile(blob: Blob, fileName: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  doc.body.append(link);
  link.click();
  link.remove();
  // After the browser has taken the file.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Свали сайта (.zip)": the site as it is now, built as it would go online, to keep or host. */
export function DownloadSiteButton({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const download = async () => {
    setState('busy');
    try {
      const { blob, fileName } = await downloadSite(projectId);
      saveFile(blob, fileName);
      setState('idle');
      announce(t('manage.download.done', { file: fileName }));
    } catch {
      setState('failed');
    }
  };

  return (
    <>
      <button
        type="button"
        className="button"
        disabled={state === 'busy'}
        onClick={() => void download()}
      >
        <Download className="icon" aria-hidden="true" />
        {t('manage.download.button')}
      </button>
      {state === 'busy' && <p role="status">{t('manage.download.busy')}</p>}
      {state === 'failed' && (
        <p role="alert" className="manage-error">
          {t('manage.download.failed')}
        </p>
      )}
    </>
  );
}

/** A part of "Разширени": what the download is and the button. */
export function DownloadSite({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  return (
    <PanelPart title={t('manage.download.title')}>
      <p className="manage-note">{t('manage.download.text')}</p>
      <DownloadSiteButton projectId={projectId} />
    </PanelPart>
  );
}
