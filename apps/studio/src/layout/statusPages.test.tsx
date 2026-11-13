import { render, renderHook, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { messageFor, NotFoundPage, snailFor, useLogRouteError } from './StatusPages';

describe('useLogRouteError', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes an unexpected error to the console in development', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('broken');
    renderHook(() => useLogRouteError(error));
    expect(log).toHaveBeenCalledWith('Route error:', error);
  });

  it('keeps quiet about a page that does not exist', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // The shape React Router gives the error page for a 404 response.
    const notFound = { status: 404, statusText: 'Not Found', internal: false, data: null };
    renderHook(() => useLogRouteError(notFound));
    expect(log).not.toHaveBeenCalled();
  });
});

describe('the status pages', () => {
  const notFound = { status: 404, statusText: 'Not Found', internal: false, data: null };

  it('tells a missing page, a lost connection and other problems apart', () => {
    expect(messageFor(notFound, true, 'errors.projectNotFound')).toBe('errors.projectNotFound');
    expect(messageFor(new Error('x'), true, 'errors.notFound')).toBe('errors.generic');
    expect(messageFor(new TypeError('Failed to fetch'), false, 'errors.notFound')).toBe(
      'errors.offline',
    );
    expect(snailFor['errors.offline']).toBe('sleepy');
  });

  it('shows the snail as decoration, the words and the way back', () => {
    const router = createMemoryRouter([{ path: '*', Component: NotFoundPage }]);
    const { container } = render(<RouterProvider router={router} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Страницата не е намерена' }),
    ).toBeVisible();
    const snail = container.querySelector('.status-page__snail');
    expect(snail).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('button', { name: 'Опитай пак' })).toBeNull();
    expect(screen.getByRole('link', { name: /проект/i })).toBeInTheDocument();
  });
});
