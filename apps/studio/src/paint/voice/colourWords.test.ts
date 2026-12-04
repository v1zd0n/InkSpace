import { describe, expect, it } from 'vitest';

import { colourFromGuesses, colourFromSpeech, colourOfWord } from './colourWords';
import { shadeHex } from './shade';

describe('colourOfWord', () => {
  it('knows every form of a Bulgarian colour', () => {
    for (const word of ['червен', 'червено', 'червената', 'Червени']) {
      expect(colourOfWord(word), word).toBe('#e63946');
    }
    for (const word of ['синьо', 'синя', 'синия']) expect(colourOfWord(word), word).toBe('#1d4ed8');
    for (const word of ['бяло', 'бял', 'бели', 'белия']) {
      expect(colourOfWord(word), word).toBe('#ffffff');
    }
    expect(colourOfWord('жълто')).toBe('#f4c430');
    expect(colourOfWord('зелената')).toBe('#2a9d8f');
    expect(colourOfWord('черно')).toBe('#2a2522');
    expect(colourOfWord('сиво')).toBe('#8a8a8a');
    expect(colourOfWord('розово')).toBe('#ff69b4');
    expect(colourOfWord('лилаво')).toBe('#7b2cbf');
    expect(colourOfWord('оранжево')).toBe('#f77f00');
    expect(colourOfWord('кафяво')).toBe('#8d5524');
    expect(colourOfWord('тюркоазено')).toBe('#20b2aa');
    expect(colourOfWord('златно')).toBe('#d4a017');
    expect(colourOfWord('бордо')).toBe('#7b1e2b');
  });

  it('knows English colours, also as speech recognition in Bulgarian spells them', () => {
    for (const [words, colour] of [
      [['red', 'ред'], '#e63946'],
      [['blue', 'блу'], '#1d4ed8'],
      [['green', 'грийн', 'грин'], '#2a9d8f'],
      [['yellow', 'йелоу', 'елоу', 'йело'], '#f4c430'],
      [['orange', 'ориндж', 'оранж'], '#f77f00'],
      [['purple', 'пърпъл', 'пърпл'], '#7b2cbf'],
      [['pink', 'пинк'], '#ff69b4'],
      [['black', 'блек', 'блак'], '#2a2522'],
      [['white', 'уайт', 'вайт'], '#ffffff'],
      [['grey', 'gray', 'грей'], '#8a8a8a'],
      [['brown', 'браун'], '#8d5524'],
    ] as const) {
      for (const word of words) expect(colourOfWord(word), word).toBe(colour);
    }
  });

  it('knows light and dark colours in one word', () => {
    expect(colourOfWord('светлосиньо')).toBe('#5fa8ff');
    expect(colourOfWord('тъмносиньо')).toBe('#1b2a6b');
    expect(colourOfWord('светлозелено')).toBe(shadeHex('#2a9d8f', 1));
    expect(colourOfWord('тъмночервено')).toBe(shadeHex('#e63946', -1));
  });

  it('takes no other word for a colour', () => {
    for (const word of ['редактор', 'синтез', 'белег', 'ментор', 'светло', 'моля', 'blueberry']) {
      expect(colourOfWord(word), word).toBeNull();
    }
  });
});

describe('colourFromSpeech', () => {
  it('finds the colour anywhere in what was said, the last one winning', () => {
    expect(colourFromSpeech('Направи го в червено.')).toBe('#e63946');
    expect(colourFromSpeech('искам синьо моля')).toBe('#1d4ed8');
    expect(colourFromSpeech('Red, please!')).toBe('#e63946');
    expect(colourFromSpeech('не жълто, а зелено')).toBe('#2a9d8f');
    expect(colourFromSpeech('какво става')).toBeNull();
  });

  it('makes a colour lighter or darker with a word before it', () => {
    expect(colourFromSpeech('светло зелено')).toBe(shadeHex('#2a9d8f', 1));
    expect(colourFromSpeech('тъмно червено')).toBe(shadeHex('#e63946', -1));
    expect(colourFromSpeech('dark blue')).toBe(shadeHex('#1d4ed8', -1));
    expect(colourFromSpeech('лайт пинк')).toBe(shadeHex('#ff69b4', 1));
  });

  it('takes the first guess of the recognizer that names a colour', () => {
    expect(colourFromGuesses(['ето', 'елоу', 'зелено'])).toBe('#f4c430');
    expect(colourFromGuesses(['нещо', 'друго'])).toBeNull();
  });
});
