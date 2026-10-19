/**
 * "Describe my page" (A24): a page in plain words, without AI, for people who cannot see it. The
 * package decides what to say and in which order – the parts of the page, what is in each part,
 * how many blocks of each kind there are, the main heading and what needs fixing for people with
 * disabilities – and the caller gives the words (the studio's translations), so the same
 * description exists in every language of the studio.
 */

/** The parts of a block the description reads (a `Block` of @ssb/schema fits). */
export interface DescribableBlock {
  id: string;
  type: string;
  props: Readonly<Record<string, unknown>>;
  children: readonly DescribableBlock[];
}

export interface DescribablePage<B extends DescribableBlock = DescribableBlock> {
  title: string;
  root: B;
}

/** An accessibility problem of one block (an `A11yIssue` of @ssb/blocks fits). */
export interface DescribableIssue {
  ruleId: string;
  blockId: string;
  params?: Readonly<Record<string, string | number>>;
}

/** The issues of one rule, in reading order. */
export interface IssueGroup {
  ruleId: string;
  issues: readonly DescribableIssue[];
}

export type DescribeLevel = 'summary' | 'detailed';

/** The words of a description, in the language it is said in. */
export interface DescribeWords<B extends DescribableBlock = DescribableBlock> {
  /** A block as a phrase inside a sentence, e.g. "снимка с описание „Мария пред театъра“". */
  block(block: B): string;
  /**
   * A block that holds others, with what is in it, e.g. "колона 2: заглавие „…“ и текст „…“".
   * `content` is empty when it holds nothing yet; `position` is its place among its siblings.
   */
  group(block: B, content: readonly string[], position: number): string;
  /** "Страницата „Начало“ е празна." */
  empty(title: string): string;
  /** "Страницата „Начало“ има 3 части: …." */
  overview(title: string, parts: readonly string[]): string;
  /** "На нея има 2 заглавия и 1 снимка." – by type, in order of appearance; null says nothing. */
  counts(counts: readonly (readonly [type: string, count: number])[]): string | null;
  /** "Главното заглавие е „…“." or, for null, that the page has none. */
  mainHeading(text: string | null): string;
  /** "За поправяне: …" – the issues by rule, in reading order; null says nothing. */
  issues(groups: readonly IssueGroup[]): string | null;
  /**
   * One part of the page in the detailed description. `content` is what the part holds, in
   * reading order (empty when nothing yet), or null for a part that holds no blocks (a menu).
   */
  part(position: number, count: number, part: string, content: readonly string[] | null): string;
}

export interface DescribeOptions<B extends DescribableBlock = DescribableBlock> {
  /** "summary": a few sentences about the whole page; "detailed" adds every part, one by one. */
  level?: DescribeLevel;
  /** Accessibility issues of the page, e.g. `checkA11y(page, registry)` of @ssb/blocks. */
  issues?: readonly DescribableIssue[];
  /** Whether a block holds other blocks (a section, columns); by default, whether it has any. */
  isContainer?: (block: B) => boolean;
}

const childrenOf = <B extends DescribableBlock>(block: B) => block.children as readonly B[];
const hasChildren = (block: DescribableBlock) => block.children.length > 0;
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Blocks in reading order, below `root` (not `root` itself). */
export function readingOrder<B extends DescribableBlock>(root: B): B[] {
  return childrenOf(root).flatMap((child) => [child, ...readingOrder(child)]);
}

/** What a description says about a page, before any words. */
export interface PageFacts<B extends DescribableBlock = DescribableBlock> {
  parts: readonly B[];
  /** Text of the first level 1 heading; null when there is none. */
  mainHeading: string | null;
  /** How many blocks of each type the page shows (not the boxes around them), by appearance. */
  counts: [type: string, count: number][];
  issues: IssueGroup[];
}

export function pageFacts<B extends DescribableBlock>(
  page: DescribablePage<B>,
  { issues = [], isContainer = hasChildren }: Omit<DescribeOptions<B>, 'level'> = {},
): PageFacts<B> {
  const all = readingOrder(page.root);
  const heading = all.find((block) => block.type === 'heading' && block.props.level === 1);

  const counts = new Map<string, number>();
  for (const block of all) {
    if (!isContainer(block)) counts.set(block.type, (counts.get(block.type) ?? 0) + 1);
  }

  // Issues of the page itself first, then in the order people meet the blocks.
  const place = new Map(all.map((block, index) => [block.id, index]));
  place.set(page.root.id, -1);
  const where = (issue: DescribableIssue) => place.get(issue.blockId) ?? all.length;
  const groups = new Map<string, DescribableIssue[]>();
  for (const issue of [...issues].sort((a, b) => where(a) - where(b))) {
    groups.set(issue.ruleId, [...(groups.get(issue.ruleId) ?? []), issue]);
  }

  return {
    parts: childrenOf(page.root),
    mainHeading: heading ? text(heading.props.text) : null,
    counts: [...counts],
    issues: [...groups].map(([ruleId, list]) => ({ ruleId, issues: list })),
  };
}

/** What a block holds, as phrases in reading order; blocks inside it say what they hold. */
function contentOf<B extends DescribableBlock>(
  block: B,
  words: DescribeWords<B>,
  isContainer: (block: B) => boolean,
): string[] {
  return childrenOf(block).map((child, index) =>
    isContainer(child)
      ? words.group(child, contentOf(child, words, isContainer), index + 1)
      : words.block(child),
  );
}

/** A description in sentences: the summary, then (when detailed) one sentence per part. */
export interface PageDescription {
  summary: string[];
  parts: string[];
}

/**
 * The page in sentences. The summary says its parts, what kinds of blocks it has, its main
 * heading and what needs fixing; "detailed" adds what is in each part, part by part.
 */
export function describePageSentences<B extends DescribableBlock>(
  page: DescribablePage<B>,
  words: DescribeWords<B>,
  { level = 'summary', ...options }: DescribeOptions<B> = {},
): PageDescription {
  const isContainer = options.isContainer ?? hasChildren;
  const facts = pageFacts(page, options);
  if (facts.parts.length === 0) return { summary: [words.empty(page.title)], parts: [] };

  const summary = [
    words.overview(
      page.title,
      facts.parts.map((part) => words.block(part)),
    ),
  ];
  const counts = words.counts(facts.counts);
  if (counts) summary.push(counts);
  summary.push(words.mainHeading(facts.mainHeading));
  const issues = words.issues(facts.issues);
  if (issues) summary.push(issues);

  const parts =
    level === 'detailed'
      ? facts.parts.map((part, index) =>
          words.part(
            index + 1,
            facts.parts.length,
            words.block(part),
            isContainer(part) ? contentOf(part, words, isContainer) : null,
          ),
        )
      : [];
  return { summary, parts };
}

/** The page in plain words, as one text (see `describePageSentences`). */
export function describePage<B extends DescribableBlock>(
  page: DescribablePage<B>,
  words: DescribeWords<B>,
  options: DescribeOptions<B> = {},
): string {
  const { summary, parts } = describePageSentences(page, words, options);
  return [...summary, ...parts].join(' ');
}

/**
 * The start of a text for a description, on one line: a line break becomes a comma (or a space
 * after a full stop), and a text longer than `maxLength` ends at the last whole word with "…".
 */
export function excerpt(value: string, maxLength = 100): string {
  const joined = value
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .reduce(
      (all, line) => (!all ? line : `${all}${/[.!?:;,…]$/u.test(all) ? '' : ','} ${line}`),
      '',
    );
  if (joined.length <= maxLength) return joined;
  const cut = joined.slice(0, maxLength - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > maxLength / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:–-]+$/u, '')}…`;
}

/**
 * An optional rewrite of the description in more natural language (by an AI service). The plain
 * description stays the source of truth: when the rewrite fails, says nothing or is so much
 * longer that it must have added things that are not on the page, the plain one is used.
 */
export async function naturalDescription(
  plain: string,
  rewrite?: (text: string) => Promise<string>,
): Promise<{ text: string; rewritten: boolean }> {
  if (!rewrite) return { text: plain, rewritten: false };
  try {
    const result = (await rewrite(plain)).trim();
    const tooLong = result.length > plain.length * 2 + 400;
    return result && !tooLong
      ? { text: result, rewritten: true }
      : { text: plain, rewritten: false };
  } catch {
    return { text: plain, rewritten: false };
  }
}
