/** The same numbers every time for the same words, so a site always has the same landscape. */
export function seeded(words: string): () => number {
  let hash = 2166136261;
  for (const char of words) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return () => {
    hash = (hash + 0x6d2b79f5) | 0;
    let value = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
