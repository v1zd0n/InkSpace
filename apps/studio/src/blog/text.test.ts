import { describe, expect, it } from 'vitest';

import { dictate, sameWords, slugify, wordsOf } from './text';

describe('slugify', () => {
  it('writes Bulgarian titles in Latin letters, as the Transliteration Act does', () => {
    expect(slugify('Римският стадион в Пловдив')).toBe('rimskiyat-stadion-v-plovdiv');
    expect(slugify('България и Европа')).toBe('bulgaria-i-evropa');
    expect(slugify('Българията')).toBe('balgariyata');
    expect(slugify('Щастие, жажда & юнак!')).toBe('shtastie-zhazhda-yunak');
    expect(slugify('Чай с хайвер')).toBe('chay-s-hayver');
  });

  it('keeps Latin letters and digits, and stays short', () => {
    expect(slugify('Café 2026')).toBe('cafe-2026');
    expect(slugify('   ')).toBe('post');
    const long = slugify('Много дълго заглавие '.repeat(10));
    // As many whole words as fit in 80 characters.
    expect(long).toBe('mnogo-dalgo-zaglavie-mnogo-dalgo-zaglavie-mnogo-dalgo-zaglavie-mnogo-dalgo');
    expect(`${long}-zaglavie`.length).toBeGreaterThan(80);
  });
});

describe('dictate', () => {
  it('puts the spoken punctuation in its place and starts sentences with a capital', () => {
    expect(dictate('здравейте запетая аз съм мария точка пиша за музеи', 'bg', true)).toEqual({
      pieces: [{ kind: 'text', text: 'Здравейте, аз съм мария. Пиша за музеи' }],
      sentenceStart: false,
    });
    expect(dictate('вярно ли е въпросителен знак', 'bg', false)).toEqual({
      pieces: [{ kind: 'text', text: 'вярно ли е?' }],
      sentenceStart: true,
    });
  });

  it('makes line breaks and paragraphs when asked', () => {
    expect(dictate('първи ред нов ред втори ред нов абзац трети', 'bg', true).pieces).toEqual([
      { kind: 'text', text: 'Първи ред' },
      { kind: 'line' },
      { kind: 'text', text: 'втори ред' },
      { kind: 'paragraph' },
      { kind: 'text', text: 'Трети' },
    ]);
  });

  it('puts quotes and dashes where they belong', () => {
    expect(dictate('тя каза отвори кавички здрасти затвори кавички', 'bg', false).pieces).toEqual([
      { kind: 'text', text: 'тя каза „здрасти“' },
    ]);
    expect(dictate('едно тире две', 'bg', false).pieces).toEqual([
      { kind: 'text', text: 'едно – две' },
    ]);
  });

  it('speaks English too', () => {
    expect(dictate('hello comma world full stop', 'en', true)).toEqual({
      pieces: [{ kind: 'text', text: 'Hello, world.' }],
      sentenceStart: true,
    });
  });
});

describe('the author keeps their words', () => {
  it('allows only punctuation, capitals and spaces to change', () => {
    expect(wordsOf('Мария, пише – за „музеи“!')).toEqual(['мария', 'пише', 'за', 'музеи']);
    expect(sameWords('мария пише за музеи', 'Мария пише за музеи.')).toBe(true);
    expect(sameWords('мария пише', 'Мария пишеше.')).toBe(false);
    expect(sameWords('мария пише', 'Мария пише днес.')).toBe(false);
    expect(sameWords('мария пише днес', 'Мария пише.')).toBe(false);
  });
});
