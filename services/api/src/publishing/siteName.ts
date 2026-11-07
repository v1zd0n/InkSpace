import { isValidSubdomain } from '@ssb/deploy';

/** Bulgarian letters in Latin, as the official transliteration (2009 law) writes them. */
const latin: Record<string, string> = {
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

const maxLength = 40;

/**
 * The subdomain a project's name suggests: "Пекарна Роза" → "pekarna-roza". Lower-case Latin
 * letters, digits and single hyphens, at most 40 characters; "site" when nothing is left, and
 * "<name>-site" for names our own servers use (api, www, …).
 */
export function siteNameOf(projectName: string): string {
  const name = [...projectName.toLowerCase()]
    .map((letter) => latin[letter] ?? letter)
    .join('')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, maxLength)
    .replace(/^-+|-+$/g, '');
  if (!name) return 'site';
  return isValidSubdomain(name) ? name : `${name}-site`;
}

/** The names to try in order when the first is taken: name, name-2, name-3, … name-50. */
export function siteNameCandidates(name: string): string[] {
  return [name, ...Array.from({ length: 49 }, (_, index) => `${name}-${index + 2}`)];
}
