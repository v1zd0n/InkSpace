import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { demoAccount, demoUserId } from '../mocks/db';
import { routes } from '../router';
import { standInStorageKey } from '../supabase/standIn';
import { mockDb, mockSupabase } from './server';

/** Renders the whole studio at `path`, with the real routes and the mock API. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);
  return { router, user };
}

/**
 * Signs the demo account in, as if the user had logged in earlier: a session of the stand-in
 * Supabase in the browser, and one of the mock API (tests call it without the bearer token).
 */
export function loginAsDemo() {
  const demo = mockDb.findUserByEmail(demoAccount.email);
  if (!demo) throw new Error('The mock API has no demo account');
  mockDb.startSession(demo.id);
  loginAs(demoUserId);
  return demo;
}

/** Signs an account of the stand-in Supabase in, as if it had logged in earlier. */
export function loginAs(userId: string) {
  window.localStorage.setItem(standInStorageKey, JSON.stringify(mockSupabase.session(userId)));
}
