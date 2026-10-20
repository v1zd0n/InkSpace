/**
 * Text helpers of the blog editor (A25): addresses made from titles, dictation with spoken
 * punctuation, and the check that a cleaned-up text kept the author's own words.
 */

/** Bulgarian letters in Latin, as the Transliteration Act (2009) has them. */
const latin: Readonly<Record<string, string>> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sht',
  ъ: 'a',
  ь: 'y',
  ю: 'yu',
  я: 'ya',
};

/**
 * The address of a post made from its title: "Римският стадион в Пловдив" → "rimskiyat-stadion-v-plovdiv".
 * Bulgarian letters in Latin by the Transliteration Act ("ия" at the end of a word is "ia", and
 * "България" is "Bulgaria"), anything else that is not a letter or digit a hyphen; at most 80
 * characters, whole words.
 */
export function slugify(title: string): string {
  const words = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, (mark) => (mark === '̆' ? mark : ''))
    .normalize('NFC')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) =>
      (word === 'българия' ? 'bulgaria' : word)
        .replace(/ия$/u, 'ia')
        .split('')
        .map((letter) => latin[letter] ?? letter)
        .join('')
        .replace(/[^a-z0-9]/g, ''),
    )
    .filter(Boolean);
  let slug = '';
  for (const word of words) {
    const next = slug ? `${slug}-${word}` : word;
    if (next.length > 80) break;
    slug = next;
  }
  return slug || 'post';
}

export type DictationLanguage = 'bg' | 'en';

/** A piece of dictated text: words, a line break, or a new paragraph. */
export type Dictated = { kind: 'text'; text: string } | { kind: 'line' } | { kind: 'paragraph' };

/** How a spoken mark joins the words: after the word before it, before the next one, or apart. */
type Join = 'after' | 'before' | 'apart';
type Spoken = { say: string; mark: string; join: Join };

/** Punctuation said aloud while dictating, longest phrases first. */
const spoken: Record<DictationLanguage, readonly Spoken[]> = {
  bg: [
    { say: 'точка и запетая', mark: ';', join: 'after' },
    { say: 'въпросителен знак', mark: '?', join: 'after' },
    { say: 'удивителен знак', mark: '!', join: 'after' },
    { say: 'отвори кавички', mark: '„', join: 'before' },
    { say: 'затвори кавички', mark: '“', join: 'after' },
    { say: 'въпросителна', mark: '?', join: 'after' },
    { say: 'удивителна', mark: '!', join: 'after' },
    { say: 'двоеточие', mark: ':', join: 'after' },
    { say: 'запетая', mark: ',', join: 'after' },
    { say: 'точка', mark: '.', join: 'after' },
    { say: 'тире', mark: '–', join: 'apart' },
  ],
  en: [
    { say: 'exclamation mark', mark: '!', join: 'after' },
    { say: 'question mark', mark: '?', join: 'after' },
    { say: 'open quote', mark: '“', join: 'before' },
    { say: 'close quote', mark: '”', join: 'after' },
    { say: 'full stop', mark: '.', join: 'after' },
    { say: 'semicolon', mark: ';', join: 'after' },
    { say: 'period', mark: '.', join: 'after' },
    { say: 'comma', mark: ',', join: 'after' },
    { say: 'colon', mark: ':', join: 'after' },
    { say: 'dash', mark: '–', join: 'apart' },
  ],
};

const breaks: Record<DictationLanguage, { line: string[]; paragraph: string[] }> = {
  bg: { line: ['нов ред'], paragraph: ['нов абзац', 'нов параграф'] },
  en: { line: ['new line'], paragraph: ['new paragraph'] },
};

const ends = new Set(['.', '?', '!']);

/**
 * What a dictated phrase writes: the words, with the punctuation that was said aloud ("запетая",
 * "точка") in its place, a capital after the end of a sentence, and line breaks and new
 * paragraphs where they were asked for. `sentenceStart`: whether the text so far ends a sentence
 * (or is empty). The caller puts a space before the first piece where the text needs one.
 */
export function dictate(
  heard: string,
  language: DictationLanguage,
  sentenceStart: boolean,
): { pieces: Dictated[]; sentenceStart: boolean } {
  const words = heard.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const pieces: Dictated[] = [];
  let text = '';
  let capital = sentenceStart;
  // The next word goes right after the text, without a space (after an opening quote).
  let glued = false;
  let index = 0;

  const flush = () => {
    if (text) pieces.push({ kind: 'text', text });
    text = '';
    glued = false;
  };
  const length = (phrase: string) => {
    const parts = phrase.split(' ');
    return parts.every((part, offset) => words[index + offset] === part) ? parts.length : 0;
  };

  while (index < words.length) {
    const paragraph = Math.max(0, ...breaks[language].paragraph.map(length));
    const line = Math.max(0, ...breaks[language].line.map(length));
    if (paragraph || line) {
      flush();
      pieces.push({ kind: paragraph ? 'paragraph' : 'line' });
      if (paragraph) capital = true;
      index += paragraph || line;
      continue;
    }
    const mark = spoken[language].find((item) => length(item.say) > 0);
    if (mark) {
      if (mark.join === 'after') text = `${text}${mark.mark}`;
      else text = `${text}${text ? ' ' : ''}${mark.mark}`;
      glued = mark.join === 'before';
      if (ends.has(mark.mark)) capital = true;
      index += mark.say.split(' ').length;
      continue;
    }
    const word = words[index]!;
    const written = capital ? word.charAt(0).toLocaleUpperCase(language) + word.slice(1) : word;
    text = `${text}${text && !glued ? ' ' : ''}${written}`;
    glued = false;
    capital = false;
    index += 1;
  }
  flush();
  return { pieces, sentenceStart: capital };
}

/** The words of a text, without punctuation, capitals or spacing: what a clean-up may not change. */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Whether a cleaned-up text has exactly the author's words, in the same order. */
export function sameWords(original: string, cleaned: string): boolean {
  const before = wordsOf(original);
  const after = wordsOf(cleaned);
  return before.length === after.length && before.every((word, index) => word === after[index]);
}
