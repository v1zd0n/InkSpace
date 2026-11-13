import { afterEach, describe, expect, it, vi } from 'vitest';

import { useDisplayStore } from '../display/displayStore';
import { i18n } from '../i18n';
import type { Profile } from '../supabase/profile';
import { syncPreferences } from './preferenceSync';

const profile = (preferences: Record<string, unknown>): Profile => ({
  id: 'u1',
  username: 'ana',
  displayName: 'Ана',
  bio: '',
  avatarPath: null,
  showOnline: true,
  preferences,
});

const display = {
  largeTargets: true,
  highContrast: false,
  readableFont: true,
  reducedMotion: false,
  plainLanguage: false,
  theme: 'dark' as const,
};

afterEach(() => {
  vi.useRealTimers();
});

describe('settings that follow the person', () => {
  it('brings the saved settings to this device and saves a change a moment later, once', async () => {
    vi.useFakeTimers();
    const save = vi.fn(() => Promise.resolve());
    const stop = syncPreferences(profile({ display, language: 'en' }), save, 1000);
    expect(useDisplayStore.getState().preferences).toEqual(display);
    await vi.waitFor(() => expect(i18n.language).toBe('en'));

    useDisplayStore.getState().change({ highContrast: true });
    useDisplayStore.getState().change({ reducedMotion: true });
    vi.advanceTimersByTime(1000);
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith({
      display: { ...display, highContrast: true, reducedMotion: true },
      language: 'en',
    });

    stop();
    useDisplayStore.getState().change({ highContrast: false });
    vi.advanceTimersByTime(1000);
    expect(save).toHaveBeenCalledOnce();
  });

  it("gives a profile without saved settings this device's", () => {
    vi.useFakeTimers();
    const save = vi.fn(() => Promise.resolve());
    const stop = syncPreferences(profile({}), save, 1000);
    vi.advanceTimersByTime(1000);
    expect(save).toHaveBeenCalledWith({
      display: useDisplayStore.getState().preferences,
      language: 'bg',
    });
    stop();
  });
});
