import { useTranslation } from 'react-i18next';

/**
 * Shown in development when the mock API does not answer: the browser loads the studio without
 * the mock's service worker (DevTools "Bypass for network"), so every request would fail.
 */
export function MockApiProblem() {
  const { t } = useTranslation();
  return (
    <main className="status-page" id="main-content" tabIndex={-1}>
      <h1>{t('mockApi.title')}</h1>
      <p>{t('mockApi.text')}</p>
      <ol className="mock-problem__steps">
        <li>{t('mockApi.stepBypass')}</li>
        <li>{t('mockApi.stepReload')}</li>
      </ol>
      <button
        type="button"
        className="button button--primary"
        onClick={() => window.location.reload()}
      >
        {t('mockApi.reload')}
      </button>
    </main>
  );
}
