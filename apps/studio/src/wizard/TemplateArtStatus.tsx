import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { clearTemplateArt, generateTemplateArt, readTemplateArt } from './templateArt';

export function TemplateArtStatus({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'running' | 'failed' | null>(() =>
    readTemplateArt(projectId) ? 'running' : null,
  );

  useEffect(() => {
    const request = readTemplateArt(projectId);
    if (!request) return;
    const controller = new AbortController();
    const label = t('wizard.art.applied');
    void generateTemplateArt(projectId, request, controller.signal, label)
      .then((complete) => {
        if (controller.signal.aborted) return;
        if (complete) clearTemplateArt(projectId);
        setStatus(complete ? null : 'failed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('failed');
      });
    return () => controller.abort();
  }, [projectId, attempt, t]);

  if (!status) return null;
  return (
    <div className="template-art-status">
      <span role="status">{t(`wizard.art.${status}`)}</span>
      {status === 'failed' && (
        <button
          type="button"
          className="button button--small"
          onClick={() => {
            setStatus('running');
            setAttempt((count) => count + 1);
          }}
        >
          {t('wizard.art.retry')}
        </button>
      )}
    </div>
  );
}
