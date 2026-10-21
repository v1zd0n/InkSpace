/**
 * Capital letters drawn the way a hand writes them: each is the strokes of a pencil, in the order
 * they are drawn, in a cell 100 units high. Drawn with `stroke-dashoffset`, a word appears as if
 * someone were writing it. Latin letters A–Z and a space; a letter without a drawing is a gap.
 */
export interface PencilLetter {
  /** How wide the letter is, in the same units as its height (100). */
  width: number;
  /** SVG path data of its strokes, in the order they are drawn. */
  d: string;
}

const ring = 'M30 2 C10 2 2 24 2 50 C2 78 12 98 30 98 C50 98 58 76 58 50 C58 22 50 2 30 2';

export const pencilLetters: Readonly<Record<string, PencilLetter>> = {
  A: { width: 62, d: 'M2 98 L31 2 L60 98 M14 62 L49 61' },
  B: {
    width: 58,
    d: 'M3 2 L3 98 M3 3 L30 2 C50 2 55 14 55 24 C55 38 44 47 30 47 L4 48 M4 48 L33 48 C52 48 58 62 58 73 C58 88 47 98 30 98 L3 98',
  },
  C: {
    width: 58,
    d: 'M57 20 C51 7 42 2 31 2 C11 2 2 24 2 50 C2 78 13 98 32 98 C44 98 52 90 58 80',
  },
  D: { width: 60, d: 'M3 2 L3 98 M3 3 L22 2 C48 2 59 24 59 50 C59 78 47 98 22 98 L3 98' },
  E: { width: 54, d: 'M54 3 L3 2 L3 98 L55 97 M3 49 L42 48' },
  F: { width: 52, d: 'M53 3 L3 2 L3 98 M3 48 L40 47' },
  G: {
    width: 60,
    d: 'M57 20 C51 7 42 2 31 2 C11 2 2 24 2 50 C2 78 13 98 33 98 C51 98 59 84 59 70 L59 56 L35 56',
  },
  H: { width: 58, d: 'M3 2 L3 98 M56 2 L56 98 M3 50 L56 49' },
  I: { width: 26, d: 'M2 3 L25 2 M13 2 L13 98 M2 98 L25 97' },
  J: { width: 50, d: 'M48 2 L48 72 C48 90 39 98 26 98 C12 98 4 90 2 78' },
  K: { width: 58, d: 'M3 2 L3 98 M55 2 L4 60 M20 42 L58 98' },
  L: { width: 50, d: 'M3 2 L3 98 L50 97' },
  M: { width: 76, d: 'M2 98 L5 2 L38 66 L71 2 L74 98' },
  N: { width: 60, d: 'M3 98 L3 2 L57 98 L57 2' },
  O: { width: 60, d: ring },
  P: { width: 56, d: 'M3 98 L3 2 L30 2 C48 2 56 14 56 27 C56 42 46 52 30 52 L4 52' },
  Q: { width: 62, d: `${ring} M36 72 L61 100` },
  R: {
    width: 58,
    d: 'M3 98 L3 2 L30 2 C48 2 56 14 56 27 C56 42 46 52 30 52 L4 52 M26 52 L58 98',
  },
  S: {
    width: 56,
    d: 'M54 16 C48 6 40 2 29 2 C13 2 4 12 4 25 C4 40 16 46 29 49 C44 53 56 59 56 75 C56 90 45 98 29 98 C16 98 6 92 1 82',
  },
  T: { width: 64, d: 'M2 3 L62 2 M32 2 L32 98' },
  U: { width: 60, d: 'M3 2 L3 66 C3 88 14 98 30 98 C46 98 57 88 57 66 L57 2' },
  V: { width: 62, d: 'M2 2 L31 98 L60 2' },
  W: { width: 84, d: 'M2 2 L20 98 L42 30 L64 98 L82 2' },
  X: { width: 60, d: 'M3 2 L57 98 M57 2 L3 98' },
  Y: { width: 62, d: 'M2 2 L31 52 L60 2 M31 52 L31 98' },
  Z: { width: 58, d: 'M3 3 L56 2 L3 97 L57 98' },
  ' ': { width: 34, d: '' },
};

/** Space between two letters, in the letters' units. */
export const letterGap = 20;

/** One drawn letter of a word: where it starts and how wide it is. */
export interface PlacedLetter {
  char: string;
  x: number;
  width: number;
  d: string;
}

/** A word laid out: each drawn letter where it goes, and how wide the whole word is. */
export function layoutWord(word: string): { letters: PlacedLetter[]; width: number } {
  const letters: PlacedLetter[] = [];
  let x = 0;
  for (const char of word.toUpperCase()) {
    const letter = pencilLetters[char] ?? pencilLetters[' ']!;
    if (letter.d) letters.push({ char, x, width: letter.width, d: letter.d });
    x += letter.width + letterGap;
  }
  return { letters, width: Math.max(0, x - letterGap) };
}
