import type { PlannedPage } from './plan.js';

/**
 * The snail's taste for words, without AI: what gives away a text written by a machine or by a
 * template – the phrases every site says, praise without proof, a shout in every sentence,
 * emoji, buttons that say "learn more", the same opening again and again. Each finding names
 * the place and the reason; the model rewrites only those places, once.
 */

export interface TasteIssue {
  /** Where: "page 0 / programa / title". */
  path: string;
  /** The words found there. */
  text: string;
  reason: string;
}

/** Phrases that say nothing, in Bulgarian and English (as patterns, any case). */
const cliches: readonly [RegExp, string][] = [
  [/добре дошли (на|в) (нашия|моя) (сайт|уебсайт)/i, 'a welcome to the site itself'],
  [/индивидуален подход/i, 'a phrase every business uses'],
  [/качество и професионализъм|професионализъм и качество/i, 'a phrase every business uses'],
  [/иновативн\w* решени/i, 'empty praise'],
  [/не се колебайте/i, 'a stock phrase'],
  [/на ваше разположение/i, 'a stock phrase'],
  [/(високо|най-високо) качество на (достъпни|ниски) цени/i, 'a promise without proof'],
  [/дългогодишен опит/i, 'say how many years instead'],
  [/екип от (професионалисти|специалисти|експерти)/i, 'say who they are instead'],
  [/уникалн\w* (изживяване|преживяване)/i, 'empty praise'],
  [/отключ\w* (своя|вашия|потенциал)/i, 'a machine-sounding phrase'],
  [/(вашето|твоето) пътешествие/i, 'a machine-sounding phrase'],
  [/в днешния (забързан|динамичен) свят/i, 'a machine-sounding opening'],
  [/на следващо(то)? ниво/i, 'a machine-sounding phrase'],
  [/открийте (магията|света|силата)/i, 'a machine-sounding phrase'],
  [/(ние сме|сме) (тук|насреща), за да/i, 'a stock phrase'],
  [
    /\b(unlock|elevate|seamless(ly)?|empower(ing)?|delve|tapestry|testament to|game[- ]changer)\b/i,
    'a machine-sounding word',
  ],
  [/in today'?s (fast-paced|digital) world/i, 'a machine-sounding opening'],
  [/your (journey|one-stop shop)/i, 'a machine-sounding phrase'],
  [/(look no further|we've got you covered|take it to the next level)/i, 'a stock phrase'],
  [/lorem ipsum|\{\{|\[(име|name|адрес|address)\]/i, 'a placeholder left in'],
];

/** Labels of buttons that do not say where they lead. */
const vagueButtons =
  /^(научете повече|научи повече|вижте повече|виж повече|кликнете тук|натиснете тук|прочетете още|learn more|read more|click here|see more|more)$/i;

const emoji = /\p{Extended_Pictographic}/u;

type Field = { path: string; text: string; kind: 'title' | 'body' | 'button' | 'label' };

/** Every piece of text of the plan, with where it is and what kind it is. */
function fields(pages: readonly PlannedPage[]): Field[] {
  const out: Field[] = [];
  const visit = (value: unknown, path: string, key: string) => {
    if (typeof value === 'string') {
      const kind =
        key === 'title' || key === 'name'
          ? 'title'
          : key === 'label'
            ? 'button'
            : ['eyebrow', 'time', 'value', 'price', 'role', 'author'].includes(key)
              ? 'label'
              : 'body';
      out.push({ path, text: value, kind });
    } else if (Array.isArray(value)) {
      value.forEach((item, index) => visit(item, `${path}/${index}`, key));
    } else if (value && typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) visit(item, `${path}/${name}`, name);
    }
  };
  pages.forEach((page, index) =>
    page.sections.forEach((section) => visit(section.content, `page ${index}/${section.key}`, '')),
  );
  return out;
}

/** What the taste check finds in the words of a site. */
export function tasteIssues(pages: readonly PlannedPage[]): TasteIssue[] {
  const issues: TasteIssue[] = [];
  const all = fields(pages);
  for (const field of all) {
    for (const [pattern, reason] of cliches) {
      if (pattern.test(field.text)) issues.push({ path: field.path, text: field.text, reason });
    }
    if (emoji.test(field.text))
      issues.push({ path: field.path, text: field.text, reason: 'emoji' });
    if (field.kind === 'button' && vagueButtons.test(field.text.trim()))
      issues.push({
        path: field.path,
        text: field.text,
        reason: 'a button should say where it leads',
      });
    if (field.kind === 'body' && field.text.length > 420)
      issues.push({ path: field.path, text: field.text, reason: 'too long: split it or say less' });
    if (
      field.kind !== 'label' &&
      /[A-ZА-Я]{6,}/.test(field.text) &&
      field.text === field.text.toUpperCase() &&
      field.text.length > 12
    )
      issues.push({ path: field.path, text: field.text, reason: 'shouting in capitals' });
  }
  // A shout in every other sentence.
  const exclaimed = all.filter((field) => /!/.test(field.text));
  if (exclaimed.length > 2)
    for (const field of exclaimed.slice(2))
      issues.push({
        path: field.path,
        text: field.text,
        reason: 'too many exclamation marks on the site',
      });
  // The same opening of sentences again and again ("Ние…", "Our…").
  const openings = new Map<string, Field[]>();
  for (const field of all.filter((item) => item.kind === 'body')) {
    const first = field.text
      .trim()
      .split(/\s+/)[0]
      ?.toLowerCase()
      .replace(/[^\p{L}]/gu, '');
    if (first && first.length > 1) openings.set(first, [...(openings.get(first) ?? []), field]);
  }
  for (const [word, list] of openings)
    if (list.length >= 4 && ['ние', 'нашият', 'нашата', 'нашите', 'we', 'our'].includes(word))
      for (const field of list.slice(2))
        issues.push({
          path: field.path,
          text: field.text,
          reason: `another text starting with "${word}"`,
        });
  // Titles said twice.
  const titles = new Map<string, Field>();
  for (const field of all.filter((item) => item.kind === 'title')) {
    const key = field.text.trim().toLowerCase();
    if (titles.has(key))
      issues.push({ path: field.path, text: field.text, reason: 'the same title twice' });
    else titles.set(key, field);
  }
  return issues;
}

/**
 * Puts the rewritten texts in their places (only places the check named, only strings of a
 * sensible length); returns the pages with the changes and how many were made.
 */
export function applyRewrites(
  pages: readonly PlannedPage[],
  rewrites: Readonly<Record<string, string>>,
  allowed: ReadonlySet<string>,
): { pages: PlannedPage[]; changed: number } {
  const copy = structuredClone(pages) as PlannedPage[];
  let changed = 0;
  for (const [path, value] of Object.entries(rewrites)) {
    if (!allowed.has(path) || typeof value !== 'string') continue;
    const text = value.trim();
    if (!text || text.length > 700 || emoji.test(text)) continue;
    const [pagePart, key, ...rest] = path.split('/');
    const page = copy[Number(pagePart?.replace('page ', ''))];
    const section = page?.sections.find((item) => item.key === key);
    if (!section || !rest.length) continue;
    let target: unknown = section.content;
    for (const part of rest.slice(0, -1))
      target = (target as Record<string, unknown> | undefined)?.[part];
    const last = rest[rest.length - 1]!;
    if (
      target &&
      typeof target === 'object' &&
      typeof (target as Record<string, unknown>)[last] === 'string'
    ) {
      (target as Record<string, unknown>)[last] = text;
      changed += 1;
    }
  }
  return { pages: copy, changed };
}
