import type { Block } from '@ssb/schema';
import { standInImprovement, type StandInRule } from '@ssb/sketch';

/**
 * The AI helpers' answers while no AI model is connected: fixed rules, no network, no key.
 * They are the same rules as the studio's mock API (apps/studio/src/mocks), so the studio
 * behaves the same on the real server. A real model replaces them behind `AiHelper`.
 */

export type Language = 'bg' | 'en';

export interface AiHelper {
  /** `stand-in` while the answers come from rules, `model` once an AI model answers. */
  readonly kind: 'stand-in' | 'model';
  /** "Опиши страницата" (A24): the same description in more natural words. */
  rewriteDescription(input: {
    text: string;
    language: Language;
    level: 'summary' | 'detailed';
  }): Promise<string>;
  /** "Подобри с изкуствен интелект" (A23): the drafted top-level blocks, corrected. */
  improveSketch(input: {
    image: string;
    draft: Block[];
    language: Language;
  }): Promise<{ blocks: Block[]; notes: string[] }>;
  /** A first description of a blog picture, for the author to check. */
  altText(input: { image: string; context: string; language: Language }): Promise<string>;
  /** Dictated text with punctuation and capitals. */
  cleanText(input: { text: string; language: Language }): Promise<string>;
}

type Rule = readonly [RegExp, string | ((match: string, ...groups: string[]) => string)];

const ordinals = {
  bg: ['Първата', 'Втората', 'Третата', 'Четвъртата', 'Петата', 'Шестата', 'Седмата', 'Осмата'],
  en: ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'],
} as const;

const rules: Record<Language, readonly Rule[]> = {
  bg: [
    [/^Страницата („[^“]*“) има (\d+ част(?:и)?):/, '$1 се състои от $2:'],
    [/На нея има /g, 'Общо на страницата има '],
    [/Главното заглавие е /g, 'Главното заглавие гласи '],
    [/За поправяне: /g, 'Има и какво да се поправи: '],
    [
      /Част (\d+) от \d+: /g,
      (_, position) => {
        const ordinal = ordinals.bg[Number(position) - 1];
        return ordinal ? `${ordinal} част е ` : `Част ${position} е `;
      },
    ],
    // "с" becomes "със" before a word that starts with "с" or "з".
    [/В нея първо има ([сзСЗ])/g, 'Започва със $1'],
    [/В нея първо има /g, 'Започва с '],
    [/, после /g, ', а след това '],
    [/В нея има само /g, 'Там има само '],
    [/В нея още няма нищо\./g, 'Тя още е празна.'],
  ],
  en: [
    [/^The page (“[^”]*”) has (\d+ parts?):/, '$1 is made of $2:'],
    [/It has /g, 'Altogether there are '],
    [/The main heading is /g, 'The main heading reads '],
    [/To fix: /g, 'Still to fix: '],
    [
      /Part (\d+) of \d+: /g,
      (_, position) => {
        const ordinal = ordinals.en[Number(position) - 1];
        return ordinal ? `The ${ordinal} part is ` : `Part ${position} is `;
      },
    ],
    [/It starts with /g, 'It opens with '],
    [/, then /g, ', followed by '],
    [/It only has /g, 'All it holds is '],
    [/It is still empty\./g, 'Nothing is in it yet.'],
  ],
};

const partStart: Record<Language, RegExp> = {
  bg: /\s(?=Част \d+ от \d+: )/,
  en: /\s(?=Part \d+ of \d+: )/,
};

/** The studio's page description in other words: a paragraph for the summary and each part. */
export function naturalWording(text: string, language: Language): string {
  return text
    .trim()
    .split(partStart[language])
    .map((paragraph) =>
      rules[language].reduce(
        (result, [pattern, replacement]) =>
          typeof replacement === 'string'
            ? result.replace(pattern, replacement)
            : result.replace(pattern, replacement),
        paragraph.trim(),
      ),
    )
    .join('\n\n');
}

/** Capitals at the start of sentences, no space before punctuation, a full stop at the end. */
export function standInPunctuation(text: string): string {
  const tidy = text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:?!])/g, '$1')
    .trim();
  const capitals = tidy.replace(
    /(^|[.?!]\s+)(\p{Ll})/gu,
    (_, before: string, letter: string) => `${before}${letter.toLocaleUpperCase()}`,
  );
  return /[.?!…]$/.test(capitals) ? capitals : `${capitals}.`;
}

/** A description to start from: what the post is about. The author must check it. */
export function standInAltText(context: string, language: Language): string {
  // A painting of the studio says what is on it ("…На нея: 2 звезди; текст „…“. Цветове: …").
  const drawn = /(?:На нея|On it): (.+?)\.(?: (?:Цветове|Colours): (.+?)\.)?$/m.exec(context);
  if (drawn) {
    const [, what = '', colours] = drawn;
    if (language === 'en') return `A painting with ${what}${colours ? ` in ${colours}` : ''}`;
    return `Рисунка с ${what}${colours ? ` в цветове ${colours}` : ''}`;
  }
  const title = context.split('\n')[0]?.trim().slice(0, 120) ?? '';
  if (language === 'en') return title ? `A picture for “${title}”` : 'A picture';
  return title ? `Снимка към „${title}“` : 'Снимка';
}

/** The notes of the sketch stand-in, the same words as the studio's (sketch.improve.rules). */
const ruleNotes: Record<Language, Record<StandInRule | 'none', string>> = {
  bg: {
    footer: 'Последната част, само с текст и бутони, е долната част на страницата.',
    heading: 'Секция, която започва с текст, започва със заглавие.',
    mainHeading: 'Страницата има едно главно заглавие: първото.',
    none: 'Черновата следва правилата за страница; не предлагам промени.',
  },
  en: {
    footer: 'The last part, with only texts and buttons, is the footer of the page.',
    heading: 'A section that starts with a text starts with a heading.',
    mainHeading: 'The page has one main heading: the first one.',
    none: 'The draft follows the rules of a page; I suggest no changes.',
  },
};

/** The helpers answered by rules (no AI model connected). */
export function standInHelper(): AiHelper {
  return {
    kind: 'stand-in',
    rewriteDescription: async ({ text, language }) => naturalWording(text, language),
    improveSketch: async ({ draft, language }) => {
      const { blocks, rules: used } = standInImprovement(draft);
      const notes = used.length
        ? used.map((rule) => ruleNotes[language][rule])
        : [ruleNotes[language].none];
      return { blocks, notes };
    },
    altText: async ({ context, language }) => standInAltText(context, language).slice(0, 250),
    cleanText: async ({ text }) => standInPunctuation(text),
  };
}
