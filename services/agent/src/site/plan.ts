import { z } from 'zod';

import { kitIds } from '../art/kits.js';
import { directionIds } from './directions.js';
import { dayTimes, landscapeKinds } from './looks.js';

/**
 * What the model writes when the snail makes a site, in three small steps (the free Groq tier
 * takes about 8000 tokens a minute): the brief (and questions when something essential is
 * missing), the concept (the world, the direction and the pages), and the words of each page.
 * Everything it writes is checked here; the blocks are built from it in code (build.ts), so the
 * model never writes HTML, CSS or a block tree.
 */

/**
 * A text as a model writes it: a list of phrases is one text ("сауна, личен треньор"), and a
 * number is its digits; anything else is left for the check to refuse.
 */
const asText = (value: unknown) =>
  Array.isArray(value) &&
  value.every((item) => typeof item === 'string' || typeof item === 'number')
    ? value.join(', ')
    : typeof value === 'number'
      ? String(value)
      : value;

const line = (max: number) => z.preprocess(asText, z.string().trim().min(1).max(max));

/**
 * A list as a model writes it: one longer than allowed is cut to its first `max` items (more
 * ideas than room is no reason to lose them all); one shorter than `min` is refused.
 */
const list = <T extends z.ZodType>(item: T, min: number, max: number) =>
  z.preprocess(
    (value) => (Array.isArray(value) ? value.slice(0, max) : value),
    z.array(item).min(min).max(max),
  );
const optionalLine = (max: number) => z.preprocess(asText, z.string().trim().max(max).optional());

export const briefSchema = z.object({
  /** The name of the site or of what it is about. */
  name: line(80),
  /** What it is: an event, a bakery, a portfolio… (one short phrase). */
  kind: line(80),
  audience: optionalLine(200),
  offer: optionalLine(400),
  place: optionalLine(160),
  /** When it happens or when it is open, if the person said. */
  time: optionalLine(160),
  /** Facts the person gave that must appear as they are (prices, dates, names, numbers). */
  facts: z.array(line(200)).max(12).default([]),
  contact: z
    .object({
      email: optionalLine(120),
      phone: optionalLine(40),
      address: optionalLine(200),
    })
    .default({}),
  /** The feeling the person wants, in their words. */
  feeling: optionalLine(160),
  /** What the person does not want (colours, styles, words). */
  avoid: optionalLine(200),
});
export type Brief = z.infer<typeof briefSchema>;

export const questionSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/),
  text: line(200),
  /** Ready answers to press (the person may also write their own, or let the snail decide). */
  options: list(line(60), 2, 5),
});
export type SiteQuestion = z.infer<typeof questionSchema>;

/** The first step: the brief, and up to three questions when something essential is missing. */
export const understandingSchema = z.object({
  ready: z.boolean(),
  researchTopic: optionalLine(100).catch(undefined),
  // Without a name yet (the snail asks for it), the site is called by what it is.
  brief: z.preprocess((value) => {
    if (!value || typeof value !== 'object') return value;
    const brief = value as { name?: unknown; kind?: unknown };
    const named = typeof brief.name === 'string' && brief.name.trim();
    if (named || typeof brief.kind !== 'string' || !brief.kind.trim()) return value;
    const kind = brief.kind.trim();
    return { ...brief, name: kind.charAt(0).toUpperCase() + kind.slice(1) };
  }, briefSchema),
  // A question the model wrote in another shape is left out, not the brief.
  questions: z.preprocess(
    (value) =>
      Array.isArray(value)
        ? value.filter((question) => questionSchema.safeParse(question).success).slice(0, 3)
        : value,
    z.array(questionSchema).max(3).default([]),
  ),
});
export type Understanding = z.infer<typeof understandingSchema>;

/** The kinds of sections a page is made of (patterns, built by build.ts). */
export const patternIds = [
  'hero',
  'band',
  'story',
  'services',
  'steps',
  'numbers',
  'quote',
  'menu',
  'schedule',
  'faq',
  'team',
  'cta',
  'contact',
] as const;
export type PatternId = (typeof patternIds)[number];

/** What each pattern is for, as the model is told. */
export const patternUses: Readonly<Record<PatternId, string>> = {
  hero: 'the opening scene with the h1, one sentence and one or two buttons (first on the home page only)',
  band: 'a band of 3–6 short phrases between sections (date, place, what is special)',
  story: 'a few paragraphs about who, why or how, beside a picture of the world',
  services: '3–6 things offered, each with a short title, one sentence and an icon',
  steps: '3–4 steps of how it works or how to take part',
  numbers: '2–4 big numbers with what they count (only real numbers from the brief)',
  quote:
    'one sentence someone said, with who said it (only if the brief has one, or a promise of the owner signed by them)',
  menu: 'a list of products or prices (name, price, a note)',
  schedule: 'a programme or opening hours as times with what happens',
  faq: '3–6 questions people really ask, with short answers',
  team: '2–6 people with name, role and one sentence',
  cta: 'a short closing call to act, with one button',
  contact: 'how to reach: email, phone, address, hours, and a form',
};

const sectionKey = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(40);

export const conceptSchema = z.object({
  world: z.object({
    /** Two to four words in the language of the site: "Нощният панаир". */
    name: line(60),
    /** One sentence in the language of the site: why this world fits. */
    idea: line(300),
  }),
  // A direction the model got wrong becomes the warm, all-round one; a style of pictures it got
  // wrong (often the direction's name written there) is left to the direction.
  direction: z.enum(directionIds).catch('morning-street'),
  kit: z.enum(kitIds).optional().catch(undefined),
  pages: list(
    z.object({
      title: line(40),
      // A page of its own may have one part (a contact page); the home page gets its opening.
      // A section of a kind that does not exist is left out, not the page.
      sections: z.preprocess(
        (value) =>
          Array.isArray(value)
            ? value.filter(
                (section: unknown) =>
                  !!section &&
                  typeof section === 'object' &&
                  patternIds.includes((section as { pattern?: never }).pattern as never),
              )
            : value,
        list(z.object({ key: sectionKey, pattern: z.enum(patternIds) }), 1, 9),
      ),
    }),
    1,
    4,
  ),
  /** The pictures, in English, without style words (the style comes from the kit). */
  art: z.object({
    scene: line(700),
    /** Where the words stand over the scene: the calm part of the painting. */
    space: z.enum(['left', 'center', 'right']).default('left').catch('left'),
    character: optionalLine(400),
    props: list(line(300), 0, 2).default([]),
  }),
  /** The land behind the opening, drawn in the studio at once; a wrong one is the direction's. */
  land: z
    .object({ kind: z.enum(landscapeKinds), time: z.enum(dayTimes) })
    .optional()
    .catch(undefined),
});
export type Concept = z.infer<typeof conceptSchema>;

const cta = z.object({ label: line(40), target: line(60) });
const eyebrow = optionalLine(48);
const title = line(90);
const accent = optionalLine(40);

export const contentSchemas = {
  hero: z.object({
    eyebrow,
    title,
    accent,
    lead: line(400),
    cta: cta.optional(),
    cta2: cta.optional(),
  }),
  band: z.object({ items: list(line(40), 3, 6) }),
  story: z.object({
    eyebrow,
    title,
    accent,
    paragraphs: list(line(700), 1, 3),
    // A model may copy the list of choices ("character|none"): the first choice it names counts.
    picture: z.preprocess(
      (value) =>
        typeof value === 'string'
          ? (['character', 'prop1', 'prop2', 'none'].find((choice) => value.includes(choice)) ??
            'none')
          : value,
      z.enum(['character', 'prop1', 'prop2', 'none']).default('none'),
    ),
  }),
  services: z.object({
    eyebrow,
    title,
    accent,
    intro: optionalLine(300),
    items: list(z.object({ title: line(80), text: line(260), icon: optionalLine(20) }), 2, 6),
  }),
  steps: z.object({
    eyebrow,
    title,
    accent,
    items: list(z.object({ title: line(80), text: line(260) }), 2, 5),
  }),
  numbers: z.object({
    eyebrow,
    title: optionalLine(90),
    items: list(z.object({ value: line(12), label: line(60) }), 2, 4),
  }),
  quote: z.object({ text: line(400), author: line(80), role: optionalLine(100) }),
  menu: z.object({
    eyebrow,
    title,
    accent,
    items: list(
      z.object({ name: line(80), price: optionalLine(30), note: optionalLine(160) }),
      2,
      12,
    ),
    note: optionalLine(240),
  }),
  schedule: z.object({
    eyebrow,
    title,
    accent,
    items: list(z.object({ time: line(40), title: line(80), text: optionalLine(200) }), 2, 8),
  }),
  faq: z.object({
    eyebrow,
    title,
    items: list(z.object({ q: line(160), a: line(500) }), 2, 6),
  }),
  team: z.object({
    eyebrow,
    title,
    items: list(z.object({ name: line(60), role: line(80), text: optionalLine(240) }), 1, 6),
  }),
  cta: z.object({ title, accent, text: line(260), cta }),
  contact: z.object({
    eyebrow,
    title,
    accent,
    text: optionalLine(300),
    email: optionalLine(120),
    phone: optionalLine(40),
    address: optionalLine(200),
    hours: optionalLine(200),
    form: z.boolean().default(true),
  }),
} satisfies Record<PatternId, z.ZodType>;

export type Content<P extends PatternId = PatternId> = z.infer<(typeof contentSchemas)[P]>;

/** The words of one page, as the model writes them: section by section, by their keys. */
export const pageWordsSchema = z.object({
  sections: z.array(z.object({ key: sectionKey, content: z.record(z.string(), z.unknown()) })),
});

/** A section of the finished plan: its key, pattern and checked words. */
export interface PlannedSection {
  key: string;
  pattern: PatternId;
  content: Content;
}

export interface PlannedPage {
  title: string;
  sections: PlannedSection[];
}

/**
 * The words of a page checked against the concept: every section of the concept that has valid
 * words, in the concept's order. A section the model left out or wrote wrongly is dropped (a
 * page with fewer sections is better than one with broken ones); the hero never is.
 */
/**
 * The words as the model wrote them, without what it left empty: empty texts, and buttons,
 * items and lists with nothing in them (a model fills every field of a shape, often with "").
 */
export function withoutBlanks(value: unknown): unknown {
  if (typeof value === 'string') return value.trim() ? value : undefined;
  if (Array.isArray(value)) {
    const items = value.map(withoutBlanks).filter((item) => item !== undefined);
    return items.length ? items : undefined;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .map(([key, item]) => [key, withoutBlanks(item)] as const)
      .filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

export function checkPageWords(
  page: Concept['pages'][number],
  words: unknown,
): { page: PlannedPage; problems: string[] } {
  const problems: string[] = [];
  const parsed = pageWordsSchema.safeParse(words);
  const given = new Map(
    parsed.success ? parsed.data.sections.map((section) => [section.key, section.content]) : [],
  );
  if (!parsed.success) problems.push(`${page.title}: the words are not in the expected shape`);
  const sections: PlannedSection[] = [];
  for (const { key, pattern } of page.sections) {
    const result = contentSchemas[pattern].safeParse(withoutBlanks(given.get(key)) ?? {});
    if (result.success) sections.push({ key, pattern, content: result.data as Content });
    else
      problems.push(
        `${page.title}/${key} (${pattern}): ${result.error.issues[0]?.message ?? 'invalid'}`,
      );
  }
  return { page: { title: page.title, sections }, problems };
}
