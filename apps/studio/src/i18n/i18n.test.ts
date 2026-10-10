import { describe, expect, it } from 'vitest';

import { defaultLanguage, i18n, isLanguage, readSavedLanguage, setLanguage } from './index';
import bg from './locales/bg.json';
import en from './locales/en.json';

/** Flattens nested translations into `[key, text]` pairs, e.g. `['auth.login.title', 'Вход']`. */
function entries(value: object, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, child]): [string, string][] => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof child === 'object' && child !== null
      ? entries(child, path)
      : [[path, String(child)]];
  });
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((match) => match[1] ?? '').sort();
}

describe('translations', () => {
  it('have the same keys in Bulgarian and English', () => {
    const bgKeys = entries(bg).map(([key]) => key);
    const enKeys = entries(en).map(([key]) => key);
    expect(enKeys.sort()).toEqual(bgKeys.sort());
  });

  it('have no empty texts', () => {
    for (const [key, text] of [...entries(bg), ...entries(en)]) {
      expect(text.trim(), key).not.toBe('');
    }
  });

  it('use the same placeholders in both languages', () => {
    const english = new Map(entries(en));
    for (const [key, text] of entries(bg)) {
      expect(placeholders(english.get(key) ?? ''), key).toEqual(placeholders(text));
    }
  });
});

describe('i18n', () => {
  it('uses Bulgarian by default', () => {
    expect(defaultLanguage).toBe('bg');
    expect(i18n.language).toBe('bg');
    expect(i18n.t('auth.login.title')).toBe('Вход');
  });

  it('switches to English, remembers the choice and updates the lang attribute', async () => {
    await setLanguage('en');

    expect(i18n.t('auth.login.title')).toBe('Log in');
    expect(document.documentElement.lang).toBe('en');
    expect(readSavedLanguage(window.localStorage)).toBe('en');
  });
});

describe('isLanguage', () => {
  it('accepts only supported languages', () => {
    expect(isLanguage('bg')).toBe(true);
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('de')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });
});

describe('readSavedLanguage', () => {
  it('returns the saved language', () => {
    window.localStorage.setItem('ssb.language', 'en');
    expect(readSavedLanguage(window.localStorage)).toBe('en');
  });

  it('falls back to Bulgarian for unsupported or missing values', () => {
    window.localStorage.setItem('ssb.language', 'de');
    expect(readSavedLanguage(window.localStorage)).toBe('bg');
    expect(readSavedLanguage(null)).toBe('bg');
  });
});
