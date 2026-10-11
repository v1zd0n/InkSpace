import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import './styles/index.css';

import { prepareAnnouncer } from '@ssb/a11y';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';

import { restoreLanguage } from './i18n';
import { createAppRouter } from './router';

async function start() {
  // Until services/api is ready, development runs against the mock API (src/mocks).
  if (import.meta.env.DEV) {
    const { startMockApi } = await import('./mocks/browser');
    await startMockApi();
  }
  await restoreLanguage();
  // Live regions must exist before the first announcement, or screen readers miss it.
  prepareAnnouncer();

  const root = document.getElementById('root');
  if (!root) {
    throw new Error('Root element #root not found');
  }

  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={createAppRouter()} />
    </StrictMode>,
  );
}

void start();
