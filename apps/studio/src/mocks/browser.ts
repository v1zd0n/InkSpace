import { setupWorker } from 'msw/browser';

import { safeLocalStorage } from '../utils/storage';
import { createMockDb } from './db';
import { createHandlers } from './handlers';

/**
 * Starts the mock API in the browser. Only main.tsx calls it, in development, so neither
 * MSW nor the mock data end up in the production build.
 */
export async function startMockApi(): Promise<void> {
  const worker = setupWorker(...createHandlers(createMockDb(safeLocalStorage())));
  // Requests the mock does not know (Vite modules, fonts, …) go to the network as usual.
  await worker.start({ onUnhandledFrame: 'bypass' });
}
