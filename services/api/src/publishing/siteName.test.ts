import { isValidSubdomain } from '@ssb/deploy';
import { describe, expect, it } from 'vitest';

import { siteNameCandidates, siteNameOf } from './siteName.js';

describe('siteNameOf', () => {
  it('writes Bulgarian names in Latin letters, as the official transliteration does', () => {
    expect(siteNameOf('Пекарна Роза')).toBe('pekarna-roza');
    expect(siteNameOf('Щастливо жълто ябълково дърво')).toBe('shtastlivo-zhalto-yabalkovo-darvo');
    expect(siteNameOf('Цветя и чай – Юлия')).toBe('tsvetya-i-chay-yuliya');
  });

  it('keeps Latin letters and digits, drops accents and every other sign', () => {
    expect(siteNameOf('Café Ünal & Co. 2026!')).toBe('cafe-unal-co-2026');
    expect(siteNameOf('  --Моят   сайт--  ')).toBe('moyat-sayt');
  });

  it('gives "site" when nothing usable is left, and never one of our own names', () => {
    expect(siteNameOf('***')).toBe('site');
    expect(siteNameOf('')).toBe('site');
    expect(siteNameOf('API')).toBe('api-site');
    expect(siteNameOf('www')).toBe('www-site');
  });

  it('is at most 40 characters and never ends with a hyphen', () => {
    const name = siteNameOf('Много дълго име на сайт за проверка на дължината на адреса');
    expect(name.length).toBeLessThanOrEqual(40);
    expect(name).not.toMatch(/-$/);
    expect(isValidSubdomain(name)).toBe(true);
  });
});

describe('siteNameCandidates', () => {
  it('tries the name, then the name with a number', () => {
    expect(siteNameCandidates('pekarna-roza').slice(0, 3)).toEqual([
      'pekarna-roza',
      'pekarna-roza-2',
      'pekarna-roza-3',
    ]);
    expect(siteNameCandidates('x').every((name) => isValidSubdomain(name))).toBe(true);
  });
});
