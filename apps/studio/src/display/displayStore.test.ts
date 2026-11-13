import { afterEach, describe, expect, it, vi } from 'vitest';

import { i18n } from '../i18n';
import {
  applyDisplayPreferences,
  effectivePreferences,
  followSystemPreferences,
  readSystemPreferences,
  useDisplayStore,
} from './displayStore';
import { defaultDisplayPreferences, readDisplayPreferences } from './preferences';

/** A matchMedia that answers yes to the given queries and lets a test fire changes. */
function fakeMatchMedia(matching: Set<string>) {
  const listeners = new Map<string, (() => void)[]>();
  const matchMedia = (query: string) => ({
    media: query,
    get matches() {
      return matching.has(query);
    },
    addEventListener: (_type: string, listener: () => void) =>
      listeners.set(query, [...(listeners.get(query) ?? []), listener]),
    removeEventListener: (_type: string, listener: () => void) =>
      listeners.set(
        query,
        (listeners.get(query) ?? []).filter((item) => item !== listener),
      ),
  });
  const fire = (query: string) => listeners.get(query)?.forEach((listener) => listener());
  return { matchMedia: matchMedia as unknown as Window['matchMedia'], fire, listeners };
}

const root = () => document.documentElement;

describe('the display store', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('applies a change at once and remembers it', () => {
    useDisplayStore.getState().change({ largeTargets: true, readableFont: true });

    expect(root().dataset).toMatchObject({ targets: 'large', font: 'readable' });
    expect(readDisplayPreferences()).toMatchObject({ largeTargets: true, readableFont: true });

    useDisplayStore.getState().reset();
    expect(root().dataset.targets).toBeUndefined();
    expect(useDisplayStore.getState().preferences).toEqual(defaultDisplayPreferences);
  });

  it('switches every text to plain language and back', () => {
    expect(i18n.t('editor.tabs.layers')).toBe('Слоеве');
    useDisplayStore.getState().change({ plainLanguage: true });
    expect(i18n.t('editor.tabs.layers')).toBe('Какво има на страницата');
    // Keys without a plain text keep the usual one.
    expect(i18n.t('editor.undo')).toBe('Отмени');

    useDisplayStore.getState().change({ plainLanguage: false });
    expect(i18n.t('editor.tabs.layers')).toBe('Слоеве');
  });

  it('restores the choices of an earlier visit', () => {
    window.localStorage.setItem('ssb.display', JSON.stringify({ highContrast: true }));
    useDisplayStore.getState().restore();
    expect(root().dataset.contrast).toBe('high');
    expect(useDisplayStore.getState().preferences.highContrast).toBe(true);
  });

  it('adds what the system asks for, without changing what people chose', () => {
    const chosen = { ...defaultDisplayPreferences, largeTargets: true };
    expect(
      effectivePreferences(chosen, { highContrast: true, reducedMotion: false, dark: false }),
    ).toEqual({
      ...chosen,
      highContrast: true,
    });

    const { matchMedia } = fakeMatchMedia(new Set(['(prefers-reduced-motion: reduce)']));
    expect(readSystemPreferences({ matchMedia } as Window)).toEqual({
      highContrast: false,
      reducedMotion: true,
      dark: false,
    });
    applyDisplayPreferences(chosen, { highContrast: false, reducedMotion: true, dark: false });
    expect(root().dataset).toMatchObject({ targets: 'large', motion: 'reduced' });
  });

  it('is light, dark, or as the system is now', () => {
    const light = { highContrast: false, reducedMotion: false, dark: false };
    const dark = { ...light, dark: true };
    const chosen = (theme: 'light' | 'dark' | 'system') => ({
      ...defaultDisplayPreferences,
      theme,
    });
    expect(effectivePreferences(chosen('light'), dark).theme).toBe('light');
    expect(effectivePreferences(chosen('dark'), light).theme).toBe('dark');
    expect(effectivePreferences(chosen('system'), light).theme).toBe('light');
    expect(effectivePreferences(chosen('system'), dark).theme).toBe('dark');

    applyDisplayPreferences(chosen('system'), dark);
    expect(root().dataset.theme).toBe('dark');
    // High contrast from the system wins: black on white.
    applyDisplayPreferences(chosen('dark'), { ...dark, highContrast: true });
    expect(root().dataset.theme).toBeUndefined();
    applyDisplayPreferences(defaultDisplayPreferences, light);
  });

  it('follows the system when its wishes change while the studio is open', () => {
    const matching = new Set<string>();
    const fake = fakeMatchMedia(matching);
    vi.spyOn(window, 'matchMedia').mockImplementation(fake.matchMedia);
    const stop = followSystemPreferences(window);

    matching.add('(prefers-contrast: more)');
    fake.fire('(prefers-contrast: more)');
    expect(root().dataset.contrast).toBe('high');

    matching.delete('(prefers-contrast: more)');
    fake.fire('(prefers-contrast: more)');
    expect(root().dataset.contrast).toBeUndefined();

    stop();
    expect(fake.listeners.get('(prefers-contrast: more)')).toEqual([]);
  });
});
