import { prepareAnnouncer } from '@ssb/a11y';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { ProviderButtons } from './ProviderButtons';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('ProviderButtons', () => {
  it('goes to the provider, which comes back to /auth/callback and on to the wanted page', async () => {
    prepareAnnouncer();
    const go = vi.fn();
    const router = createMemoryRouter([{ path: '/login', element: <ProviderButtons go={go} /> }], {
      initialEntries: ['/login?redirectTo=%2Fnew'],
    });
    render(<RouterProvider router={router} />);
    const user = userEvent.setup();

    expect(screen.getByRole('button', { name: 'Продължи с GitHub' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Продължи с Google' }));

    await waitFor(() => expect(go).toHaveBeenCalledOnce());
    const target = new URL(String(go.mock.calls[0]?.[0]));
    expect(target.pathname).toBe('/__supabase/auth/v1/authorize');
    expect(target.searchParams.get('provider')).toBe('google');
    const back = new URL(target.searchParams.get('redirect_to') ?? '');
    expect(back.pathname).toBe('/auth/callback');
    expect(back.searchParams.get('redirectTo')).toBe('/new');
    await waitFor(() => expect(liveText()).toBe('Отваряме входа с Google…'));
    expect(screen.getByRole('button', { name: 'Отваряме Google…' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('marks a GitHub sign-in, so its token is kept at /auth/callback', async () => {
    const go = vi.fn();
    const router = createMemoryRouter([{ path: '/login', element: <ProviderButtons go={go} /> }], {
      initialEntries: ['/login'],
    });
    render(<RouterProvider router={router} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Продължи с GitHub' }));
    await waitFor(() => expect(go).toHaveBeenCalledOnce());
    expect(window.sessionStorage.getItem('ssb.github.pending')).toBe('public_repo');
    // The permission to make repositories comes with signing in.
    const target = new URL(String(go.mock.calls[0]?.[0]));
    expect(target.searchParams.get('scopes')).toBe('public_repo');
  });
});
