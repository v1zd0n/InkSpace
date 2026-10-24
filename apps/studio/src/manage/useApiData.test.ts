import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useApiData } from './useApiData';

describe('useApiData', () => {
  it('is loading, then ready with the data', async () => {
    const { result } = renderHook(() => useApiData('a', () => Promise.resolve(1)));
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current).toMatchObject({ status: 'ready', data: 1 }));
  });

  it('fails when the call fails', async () => {
    const { result } = renderHook(() =>
      useApiData('a', () => Promise.reject(new Error('offline'))),
    );
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.data).toBeUndefined();
  });

  it('loads again for another key and ignores the old answer', async () => {
    const load = vi.fn((key: string) => Promise.resolve(key));
    const { result, rerender } = renderHook(({ key }) => useApiData(key, () => load(key)), {
      initialProps: { key: 'first' },
    });
    await waitFor(() => expect(result.current.data).toBe('first'));

    rerender({ key: 'second' });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.data).toBe('second'));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('takes new data from a call and reloads on request', async () => {
    let value = 1;
    const { result } = renderHook(() => useApiData('a', () => Promise.resolve(value)));
    await waitFor(() => expect(result.current.data).toBe(1));

    act(() => result.current.set(5));
    expect(result.current.data).toBe(5);

    value = 7;
    await act(() => result.current.reload());
    expect(result.current.data).toBe(7);
  });
});
