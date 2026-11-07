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

/** What a post's address may look like (after /blog/). */
export const postSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * The address of a post made from its title, the same rule as the studio's editor:
 * "Римският стадион в Пловдив" → "rimskiyat-stadion-v-plovdiv". Bulgarian letters in Latin by
 * the Transliteration Act ("ия" at the end of a word is "ia", "България" is "Bulgaria"), any
 * other character that is not a letter or digit a hyphen; at most 80 characters, whole words.
 */
export function slugify(title: string): string {
  const words = title
    .toLowerCase()
    .normalize('NFKD')
    // Accents go, except the breve of "й", which the letter table needs.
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
