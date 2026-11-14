/** Lower case, without quotes and punctuation, so „Публикувай“ finds публикувай. */
export function plainText(text: string): string {
  return text
    .toLocaleLowerCase('bg')
    .replace(/[„“”"'«»().,:;!?…–\-→+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words of a search, as `matchesWords` compares them; none for an empty search. */
export function searchWords(query: string): string[] {
  return plainText(query).split(' ').filter(Boolean);
}

/**
 * Whether the text holds every word of the query, each at the start of one of its words, so
 * "публик" finds "публикуване" but "ликув" does not. An empty query matches everything.
 */
export function matchesWords(query: string, text: string): boolean {
  const words = searchWords(query);
  if (words.length === 0) return true;
  const haystack = ` ${plainText(text)}`;
  return words.every((word) => haystack.includes(` ${word}`));
}
