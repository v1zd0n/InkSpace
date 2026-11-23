import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import bg from '../i18n/locales/bg.json';
import en from '../i18n/locales/en.json';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { markWhatsNewSeen, whatsNew, whatsNewUnseen } from './whatsNew';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  } as unknown as Storage;
}

describe('what is new', () => {
  it('has a text for every point, in Bulgarian and English', () => {
    for (const locale of [bg, en]) {
      for (const item of whatsNew.items) expect(locale.help.whatsNew.items[item]).not.toBe('');
    }
  });

  it('is shown once per version, and always where nothing can be remembered', () => {
    const storage = memoryStorage();
    expect(whatsNewUnseen(storage)).toBe(true);
    markWhatsNewSeen(storage);
    expect(whatsNewUnseen(storage)).toBe(false);
    storage.setItem('ssb.whatsNew', '2020-01-01');
    expect(whatsNewUnseen(storage)).toBe(true);
    expect(() => markWhatsNewSeen(null)).not.toThrow();
  });

  it('keeps the projects clear of the release notes card', async () => {
    window.localStorage.removeItem('ssb.whatsNew');
    loginAsDemo();
    renderApp('/projects');
    await screen.findByRole('heading', { level: 1, name: 'Моите проекти' });
    expect(screen.queryByRole('region', { name: 'Какво ново' })).toBeNull();
  });

  it('is in the help too', async () => {
    renderApp('/help');
    expect(await screen.findByRole('heading', { level: 2, name: 'Какво ново' })).toBeVisible();
  });
});
