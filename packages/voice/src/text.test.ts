import { describe, expect, it } from 'vitest';

import { allowedEdits, levenshtein, wordScore } from './distance.js';
import { normalize, tokenize } from './text.js';

describe('normalize and tokenize', () => {
  it('lower-cases, drops punctuation and splits hyphens', () => {
    expect(normalize('По-голям Текст!', 'bg')).toBe('по голям текст');
    expect(normalize('  Make it — BIGGER, please. ', 'en')).toBe('make it bigger please');
    expect(tokenize('Добави „Заглавие“', 'bg')).toEqual(['добави', 'заглавие']);
    expect(tokenize('   ', 'bg')).toEqual([]);
  });
});

describe('levenshtein', () => {
  it('counts additions, removals and changes, Cyrillic letters as one each', () => {
    expect(levenshtein('заглавие', 'заглавие')).toBe(0);
    expect(levenshtein('заглафие', 'заглавие')).toBe(1);
    expect(levenshtein('изтри', 'изтрий')).toBe(1);
    expect(levenshtein('', 'бутон')).toBe(5);
    expect(levenshtein('kitten', 'sitting')).toBe(3);
  });
});

describe('wordScore', () => {
  it('allows more mistakes in longer words and none in short ones', () => {
    expect(allowedEdits(3)).toBe(0);
    expect(allowedEdits(5)).toBe(1);
    expect(allowedEdits(8)).toBe(2);
    expect(allowedEdits(12)).toBe(3);
    expect(wordScore('не', 'да')).toBe(0);
    expect(wordScore('заглафие', 'заглавие')).toBeCloseTo(0.875);
  });

  it('takes Bulgarian endings and articles as forms of the same word', () => {
    expect(wordScore('заглавието', 'заглавие')).toBe(0.95);
    expect(wordScore('синьо', 'син')).toBe(0.95);
    expect(wordScore('бутонът', 'бутон')).toBe(0.95);
    // Too long to be just an ending.
    expect(wordScore('синхронизация', 'син')).toBe(0);
  });
});
