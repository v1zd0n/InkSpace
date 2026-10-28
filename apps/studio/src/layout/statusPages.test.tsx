import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useLogRouteError } from './StatusPages';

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
