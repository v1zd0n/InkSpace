import { describe, expect, it } from 'vitest';

import { matchesWords, plainText, searchWords } from './wordSearch';

describe('word search', () => {
  it('compares lower case words without punctuation', () => {
    expect(plainText('  „Публикувай“, сега!  ')).toBe('публикувай сега');
    expect(searchWords(' Пекарна   „Слънце“ ')).toEqual(['пекарна', 'слънце']);
    expect(searchWords('  ')).toEqual([]);
  });

  it('finds every word at the start of a word of the text', () => {
    expect(matchesWords('публик', 'Публикуване на сайта')).toBe(true);
    expect(matchesWords('слън пек', 'Пекарна „Слънце“')).toBe(true);
    expect(matchesWords('ликув', 'Публикуване')).toBe(false);
    expect(matchesWords('пекарна музей', 'Пекарна')).toBe(false);
    expect(matchesWords('', 'Каквото и да е')).toBe(true);
  });
});
