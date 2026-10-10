import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { demoAccount } from '../mocks/db';
import { routes } from '../router';
import { mockDb } from './server';

/** Renders the whole studio at `path`, with the real routes and the mock API. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  render(<RouterProvider router={router} />);
  return { router, user };
}

/** Starts a mock API session for the demo account, as if the user had logged in earlier. */
export function loginAsDemo() {
  const demo = mockDb.findUserByEmail(demoAccount.email);
  if (!demo) throw new Error('The mock API has no demo account');
  mockDb.startSession(demo.id);
  return demo;
}
