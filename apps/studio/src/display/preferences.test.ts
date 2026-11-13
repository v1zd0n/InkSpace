import { describe, expect, it } from 'vitest';

import {
  applyDisplayAttributes,
  defaultDisplayPreferences,
  displayModes,
  displayThemes,
  readDisplayPreferences,
  writeDisplayPreferences,
} from './preferences';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe('display preferences', () => {
  it('are all off when nothing was saved or the storage is blocked', () => {
    expect(readDisplayPreferences(memoryStorage())).toEqual(defaultDisplayPreferences);
    expect(readDisplayPreferences(null)).toEqual(defaultDisplayPreferences);
    expect(displayModes).toHaveLength(5);
  });

  it('are remembered and read back', () => {
    const storage = memoryStorage();
    const chosen = { ...defaultDisplayPreferences, highContrast: true, plainLanguage: true };
    writeDisplayPreferences(chosen, storage);
    expect(readDisplayPreferences(storage)).toEqual(chosen);
  });

  it('count missing, wrong or broken values as off', () => {
    expect(
      readDisplayPreferences(
        memoryStorage({ 'ssb.display': '{"largeTargets":true,"highContrast":"yes","extra":1}' }),
      ),
    ).toEqual({ ...defaultDisplayPreferences, largeTargets: true });
    expect(readDisplayPreferences(memoryStorage({ 'ssb.display': '{not json' }))).toEqual(
      defaultDisplayPreferences,
    );
    expect(readDisplayPreferences(memoryStorage({ 'ssb.display': '[1,2]' }))).toEqual(
      defaultDisplayPreferences,
    );
  });

  it('start light and keep only a theme they know', () => {
    expect(defaultDisplayPreferences.theme).toBe('light');
    expect(displayThemes).toEqual(['light', 'dark', 'system']);
    expect(readDisplayPreferences(memoryStorage({ 'ssb.display': '{"theme":"dark"}' })).theme).toBe(
      'dark',
    );
    expect(readDisplayPreferences(memoryStorage({ 'ssb.display': '{"theme":"pink"}' })).theme).toBe(
      'light',
    );
  });

  it('mark the dark theme, but never together with high contrast', () => {
    const root = document.createElement('html');
    applyDisplayAttributes({ ...defaultDisplayPreferences, theme: 'dark' }, root);
    expect(root.dataset.theme).toBe('dark');
    applyDisplayAttributes(
      { ...defaultDisplayPreferences, theme: 'dark', highContrast: true },
      root,
    );
    expect(root.dataset.theme).toBeUndefined();
    applyDisplayAttributes({ ...defaultDisplayPreferences, theme: 'system' }, root);
    expect(root.dataset.theme).toBeUndefined();
  });

  it('set and remove the data attributes of the visual modes', () => {
    const root = document.createElement('html');
    applyDisplayAttributes(
      { ...defaultDisplayPreferences, largeTargets: true, readableFont: true },
      root,
    );
    expect(root.dataset).toMatchObject({ targets: 'large', font: 'readable' });
    expect(root.dataset.contrast).toBeUndefined();

    applyDisplayAttributes(
      {
        ...defaultDisplayPreferences,
        highContrast: true,
        reducedMotion: true,
        plainLanguage: true,
      },
      root,
    );
    expect({ ...root.dataset }).toEqual({ contrast: 'high', motion: 'reduced' });
  });
});
