/**
 * Levenshtein distance: how many letters must be added, removed or changed to turn `a` into `b`.
 * Works on code points, so Cyrillic letters count as one each. Two rows of the table are enough.
 */
export function levenshtein(a: string, b: string): number {
  const left = [...a];
  const right = [...b];
  if (left.length === 0) return right.length;
  if (right.length === 0) return left.length;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const change = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + change);
    }
    previous = current;
  }
  return previous[right.length]!;
}

/**
 * How many mistakes a heard word may have and still count as the expected word: none for short
 * words (where one letter changes the meaning), more for long ones.
 */
export function allowedEdits(length: number): number {
  if (length <= 3) return 0;
  if (length <= 5) return 1;
  if (length <= 8) return 2;
  return 3;
}

/**
 * How well a heard word matches an expected word, from 0 (not at all) to 1 (the same word).
 * A word that starts with the expected one and has at most three more letters is a form of it
 * – Bulgarian adds endings and articles: "заглавието" for "заглавие", "синьо" for "син".
 * Otherwise the heard word may have a few mistakes, as many as `allowedEdits` allows.
 */
export function wordScore(heard: string, expected: string): number {
  if (heard === expected) return 1;
  const heardLength = [...heard].length;
  const expectedLength = [...expected].length;
  if (expectedLength >= 3 && heard.startsWith(expected) && heardLength - expectedLength <= 3) {
    return 0.95;
  }
  const edits = levenshtein(heard, expected);
  if (edits > allowedEdits(expectedLength)) return 0;
  return Math.max(0, 1 - edits / Math.max(heardLength, expectedLength));
}
