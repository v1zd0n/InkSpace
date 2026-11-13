// The desk of every page: Unbounded for titles, Caveat for what is written by hand, Manrope for
// the rest (docs/fonts.md).
import '@fontsource-variable/caveat/index.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import '@fontsource-variable/unbounded/index.css';
// The font of the "easier to read" mode (A19); its files load only when the mode is on.
import '@fontsource/andika/400.css';
import '@fontsource/andika/700.css';
import './styles/index.css';

import { prepareAnnouncer } from '@ssb/a11y';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';

import { followSystemPreferences, useDisplayStore } from './display/displayStore';
import { restoreLanguage } from './i18n';
import { watchInstall } from './pwa/install';
import { registerServiceWorker } from './pwa/serviceWorker';
import { createAppRouter } from './router';
import { useSessionStore } from './session/sessionStore';
import { accessToken, watchSignOut } from './supabase/auth';
import { authorizedFetch } from './supabase/authorizedFetch';

async function start() {
  // Development runs against the mock API (src/mocks), unless `VITE_REAL_API=true` in .env:
  // then the dev server passes /api and /media on to services/api (vite.config.ts).
  let mock: 'ready' | 'bypassed' = 'ready';
  if (import.meta.env.DEV && import.meta.env.VITE_REAL_API !== 'true') {
    const { startMockApi } = await import('./mocks/browser');
    mock = await startMockApi();
  }
  // Every request to the API of the projects says who sends it (the Supabase session).
  globalThis.fetch = authorizedFetch(
    globalThis.fetch.bind(globalThis),
    accessToken,
    window.location.origin,
  );
  // Signed out in another tab, or the session could not be refreshed: the studio forgets the user.
  watchSignOut(() => useSessionStore.getState().setUser(null));
  await restoreLanguage();
  // Accessibility settings before the first paint, so the page never flashes the other look.
  useDisplayStore.getState().restore();
  followSystemPreferences();
  // Live regions must exist before the first announcement, or screen readers miss it.
  prepareAnnouncer();
  // The studio as an app: "Инсталирай" where the browser offers it, and the shell kept for
  // opening without a connection (production only; in development the mock has the worker).
  watchInstall();
  if (import.meta.env.PROD) registerServiceWorker();

  const root = document.getElementById('root');
  if (!root) {
    throw new Error('Root element #root not found');
  }

  if (mock === 'bypassed') {
    // Development only: without the mock API every page would fail; say why and how to fix it.
    const { MockApiProblem } = await import('./mocks/MockApiProblem');
    createRoot(root).render(
      <StrictMode>
        <MockApiProblem />
      </StrictMode>,
    );
    return;
  }

  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={createAppRouter()} />
    </StrictMode>,
  );
}

void start();
