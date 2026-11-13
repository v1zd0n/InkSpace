import type { SnailFeeling } from '../art/snail/snailMoves';

/**
 * The articles of the help (/help), in the order of the list. Their texts are in the locales
 * under `help.articles.<id>` (title, summary, keywords and the sections in order), so they are
 * read in the studio's language like every other text.
 */
export const helpArticles = [
  { id: 'start', snail: 'happy' },
  { id: 'sketch', snail: 'pointRight' },
  { id: 'paint', snail: 'proud' },
  { id: 'blocks', snail: 'pointLeft' },
  { id: 'pages', snail: 'pointUp' },
  { id: 'theme', snail: 'laughing' },
  { id: 'assistant', snail: 'listening' },
  { id: 'voice', snail: 'listening' },
  { id: 'publish', snail: 'clapping' },
  { id: 'domain', snail: 'thumbsUp' },
  { id: 'forms', snail: 'surprised' },
  { id: 'accessibility', snail: 'happy' },
] as const satisfies readonly { id: string; snail: SnailFeeling }[];

export type HelpArticle = (typeof helpArticles)[number];
export type HelpArticleId = HelpArticle['id'];

/** The article with this id, or null for an unknown one (an old or mistyped link). */
export function helpArticle(id: string | undefined): HelpArticle | null {
  return helpArticles.find((article) => article.id === id) ?? null;
}

/** Lower case, without quotes and punctuation, so „Публикувай“ finds публикувай. */
function plain(text: string): string {
  return text
    .toLocaleLowerCase('bg')
    .replace(/[„“”"'«»().,:;!?…–\-→+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The articles that hold every word of the query (in their title, summary, keywords or
 * sections, which `textOf` gives), in the order of the list; all of them for an empty query.
 * A word matches the start of a word in the text, so "публик" finds "публикуване".
 */
export function searchArticles(
  query: string,
  textOf: (id: HelpArticleId) => string,
): HelpArticle[] {
  const words = plain(query).split(' ').filter(Boolean);
  if (words.length === 0) return [...helpArticles];
  return helpArticles.filter((article) => {
    const text = ` ${plain(textOf(article.id))}`;
    return words.every((word) => text.includes(` ${word}`));
  });
}
