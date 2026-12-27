import { describe, expect, it, vi } from 'vitest';

import {
  defaultLanguage,
  i18n,
  isLanguage,
  isPlainLanguage,
  readSavedLanguage,
  setLanguage,
  setPlainLanguage,
} from './index';
import bg from './locales/bg.json';
import en from './locales/en.json';
import bgPlain from './locales/plain/bg.json';
import enPlain from './locales/plain/en.json';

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
      expect(text, key).not.toMatch(/\?{3,}/);
    }
  });

  it('use the same placeholders in both languages', () => {
    const english = new Map(entries(en));
    for (const [key, text] of entries(bg)) {
      expect(placeholders(english.get(key) ?? ''), key).toEqual(placeholders(text));
    }
  });
});

describe('plain-language texts', () => {
  it('replace usual texts only, in both languages', () => {
    const usual = new Set(entries(bg).map(([key]) => key));
    const bgKeys = entries(bgPlain).map(([key]) => key);
    expect(bgKeys.length).toBeGreaterThan(50);
    for (const key of bgKeys) expect(usual.has(key), key).toBe(true);
    expect(
      entries(enPlain)
        .map(([key]) => key)
        .sort(),
    ).toEqual(bgKeys.sort());
  });

  it('keep the placeholders of the usual texts and are never empty', () => {
    for (const [plain, usual] of [
      [bgPlain, bg],
      [enPlain, en],
    ] as const) {
      const usualTexts = new Map(entries(usual));
      for (const [key, text] of entries(plain)) {
        expect(text.trim(), key).not.toBe('');
        expect(placeholders(text), key).toEqual(placeholders(usualTexts.get(key) ?? ''));
      }
    }
  });

  it('are used while plain language is on', () => {
    setPlainLanguage(true);
    expect(isPlainLanguage()).toBe(true);
    expect(i18n.t('editor.publish')).toBe('Пусни сайта в интернет');
    expect(i18n.t('auth.login.title')).toBe('Вход');
    setPlainLanguage(false);
    expect(i18n.t('editor.publish')).toBe('Публикувай');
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

  it('loads the English texts only on the switch, with plain language if it is on', async () => {
    vi.resetModules();
    const fresh = await import('./index');
    expect(fresh.i18n.hasResourceBundle('en', 'translation')).toBe(false);

    fresh.setPlainLanguage(true);
    await fresh.setLanguage('en', null);
    expect(fresh.i18n.t('editor.publish')).toBe('Put the site online');
    expect(fresh.i18n.t('auth.login.title')).toBe('Log in');
    fresh.setPlainLanguage(false);
    expect(fresh.i18n.t('editor.publish')).toBe('Publish');
    await fresh.setLanguage('bg', null);
    expect(fresh.i18n.t('editor.publish')).toBe('Публикувай');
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
