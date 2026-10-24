/** The languages the voice commands understand. */
export const voiceLanguages = ['bg', 'en'] as const;
export type VoiceLanguage = (typeof voiceLanguages)[number];

/**
 * What speech recognition heard, made easy to compare: lower case, no punctuation, hyphens and
 * dashes as spaces, one space between words. "По-голям текст!" → "по голям текст".
 */
export function normalize(text: string, language: VoiceLanguage): string {
  return text
    .toLocaleLowerCase(language)
    .replace(/ё/g, 'е')
    .replace(/[-‐‑‒–—_/]/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The words of a normalized text. */
export function tokenize(text: string, language: VoiceLanguage): string[] {
  const normal = normalize(text, language);
  return normal ? normal.split(' ') : [];
}

/**
 * Words that add nothing to a command ("моля, добави нова снимка" means "добави снимка"); they
 * are left out before matching. "Да" and "не" are not here: they answer questions.
 */
export const fillerWords: Readonly<Record<VoiceLanguage, ReadonlySet<string>>> = {
  bg: new Set([
    'моля',
    'хайде',
    'сега',
    'искам',
    'искаш',
    'бих',
    'би',
    'можеш',
    'може',
    'ли',
    'ми',
    'го',
    'я',
    'ги',
    'това',
    'тази',
    'този',
    'тук',
    'малко',
    'още',
    'един',
    'една',
    'едно',
    'нов',
    'нова',
    'ново',
    'нови',
  ]),
  en: new Set([
    'please',
    'now',
    'can',
    'could',
    'would',
    'you',
    'want',
    'me',
    'a',
    'an',
    'the',
    'it',
    'this',
    'that',
    'some',
    'just',
    'new',
    'bit',
    'little',
    'more',
  ]),
};
