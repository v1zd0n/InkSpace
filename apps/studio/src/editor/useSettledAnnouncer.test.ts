import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { settleDelay, useSettledAnnouncer } from './useSettledAnnouncer';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('useSettledAnnouncer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says only the last of quick messages, once they stop', () => {
    const { result } = renderHook(() => useSettledAnnouncer());
    act(() => {
      result.current('Малък');
      vi.advanceTimersByTime(settleDelay / 2);
      result.current('Голям');
    });
    act(() => vi.advanceTimersByTime(settleDelay + 100));
    expect(liveText()).toBe('Голям');
  });

  it('says nothing that is still waiting when the panel closes', () => {
    const { result, unmount } = renderHook(() => useSettledAnnouncer());
    act(() => result.current('Ще изчезне'));
    unmount();
    act(() => vi.advanceTimersByTime(settleDelay * 2));
    expect(liveText()).not.toBe('Ще изчезне');
  });
});
