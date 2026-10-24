import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useMediaQuery } from './useMediaQuery';

describe('useMediaQuery', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answers the query and follows its changes', () => {
    let matches = false;
    let notify = () => undefined as void;
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          media: query,
          get matches() {
            return matches;
          },
          addEventListener: (_type: string, listener: () => void) => {
            notify = listener;
          },
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    const { result } = renderHook(() => useMediaQuery('(prefers-contrast: more)'));
    expect(result.current).toBe(false);

    matches = true;
    act(() => notify());
    expect(result.current).toBe(true);
  });
});
