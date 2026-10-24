import { setupWorker } from 'msw/browser';

import { readStorage, safeLocalStorage, safeSessionStorage, writeStorage } from '../utils/storage';
import { createMockDb } from './db';
import { createHandlers, isMockAnswer, mockProbePath } from './handlers';

/** Whether the mock API answered, or why not. */
export type MockApiState = 'ready' | 'bypassed';

/** Set while the one reload that brings the service worker back is under way. */
const reloadKey = 'ssb.mock.reloaded';

/** Asks the mock API something only it answers. */
async function mockAnswers(): Promise<boolean> {
  try {
    const response = await fetch(mockProbePath, { headers: { accept: 'application/json' } });
    return response.ok && isMockAnswer(await response.json().catch(() => null));
  } catch {
    return false;
  }
}

/**
 * Starts the mock API in the browser. Only main.tsx calls it, in development, so neither
 * MSW nor the mock data end up in the production build.
 *
 * The mock lives in a service worker. A hard reload (Shift+F5, Ctrl+F5) loads the page without
 * it, and every request would reach the dev server instead (404); one ordinary reload brings it
 * back, so the page does that once by itself. When DevTools bypass service workers ("Bypass for
 * network") a reload does not help: the studio then says so instead of failing on every page.
 */
export async function startMockApi(): Promise<MockApiState> {
  const worker = setupWorker(...createHandlers(createMockDb(safeLocalStorage())));
  // Requests the mock does not know (Vite modules, fonts, …) go to the network as usual.
  await worker.start({ onUnhandledFrame: 'bypass' });
  const session = safeSessionStorage();
  if (await mockAnswers()) {
    writeStorage(session, reloadKey, '');
    return 'ready';
  }
  if (!navigator.serviceWorker.controller && readStorage(session, reloadKey) !== 'yes') {
    writeStorage(session, reloadKey, 'yes');
    window.location.reload();
    // The page goes away; nothing after this runs.
    await new Promise(() => undefined);
  }
  return 'bypassed';
}
