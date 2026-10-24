import { describe, expect, it } from 'vitest';

import {
  type DescribableBlock,
  describePage,
  describePageSentences,
  type DescribeWords,
  excerpt,
  naturalDescription,
  pageFacts,
  readingOrder,
} from './describe.js';

let next = 0;
const block = (
  type: string,
  props: Record<string, unknown> = {},
  children: DescribableBlock[] = [],
  id = `b${(next += 1)}`,
): DescribableBlock => ({ id, type, props, children });

/** Plain English words, so the tests read like the descriptions. */
const words: DescribeWords = {
  block: (item) =>
    typeof item.props.text === 'string' ? `${item.type} "${item.props.text}"` : item.type,
  group: (item, content, position) =>
    `${item.type} ${position}: ${content.length ? content.join(', ') : 'nothing'}`,
  empty: (title) => `"${title}" is empty.`,
  overview: (title, parts) => `"${title}" has ${parts.length} parts: ${parts.join(', ')}.`,
  counts: (counts) =>
    counts.length
      ? `It has ${counts.map(([type, count]) => `${count} ${type}`).join(', ')}.`
      : null,
  mainHeading: (heading) =>
    heading === null ? 'There is no main heading.' : `The main heading is "${heading}".`,
  issues: (groups) =>
    groups.length
      ? `To fix: ${groups.map((group) => `${group.ruleId} ×${group.issues.length}`).join(', ')}.`
      : null,
  part: (position, count, part, content) =>
    `Part ${position} of ${count}: ${part}${content === null ? '' : ` with ${content.length ? content.join(', ') : 'nothing'}`}.`,
};

const menu = block('navigation');
const page = {
  title: 'Blog',
  root: block(
    'page',
    {},
    [
      menu,
      block('section', {}, [
        block('heading', { text: 'Maria', level: 1 }),
        block('columns', {}, [
          block('column', {}, [block('image', {}, [], 'photo')]),
          block('column', {}, [block('text', { text: 'Hello' }), block('button', {}, [], 'go')]),
        ]),
      ]),
      block('footer', { text: '© Maria' }, [block('text', { text: 'Bye' })]),
    ],
    'root',
  ),
};

describe('describePage', () => {
  it('says the parts, how many blocks of each kind, the main heading and what to fix', () => {
    expect(
      describePage(page, words, {
        issues: [
          { ruleId: 'link-href', blockId: 'go' },
          { ruleId: 'image-alt', blockId: 'photo' },
        ],
      }),
    ).toBe(
      '"Blog" has 3 parts: navigation, section, footer "© Maria". It has 1 navigation, 1 heading, 1 image, 2 text, 1 button. The main heading is "Maria". To fix: image-alt ×1, link-href ×1.',
    );
  });

  it('adds every part with what it holds, the boxes inside saying what they hold', () => {
    const { summary, parts } = describePageSentences(page, words, { level: 'detailed' });
    expect(summary).toHaveLength(3);
    expect(parts).toEqual([
      'Part 1 of 3: navigation.',
      'Part 2 of 3: section with heading "Maria", columns 2: column 1: image, column 2: text "Hello", button.',
      'Part 3 of 3: footer "© Maria" with text "Bye".',
    ]);
  });

  it('asks which blocks hold others, so an empty section says it is empty', () => {
    const empty = {
      title: 'New',
      root: block('page', {}, [block('section'), block('navigation')]),
    };
    const { parts } = describePageSentences(empty, words, {
      level: 'detailed',
      isContainer: (item) => ['section', 'columns', 'column', 'footer'].includes(item.type),
    });
    expect(parts).toEqual(['Part 1 of 2: section with nothing.', 'Part 2 of 2: navigation.']);
  });

  it('says when a page is empty or has no main heading', () => {
    expect(describePage({ title: 'New', root: block('page') }, words)).toBe('"New" is empty.');
    expect(
      describePage({ title: 'T', root: block('page', {}, [block('text', { text: 'x' })]) }, words),
    ).toBe('"T" has 1 parts: text "x". It has 1 text. There is no main heading.');
  });
});

describe('pageFacts', () => {
  it('reads blocks in reading order and counts only what people see, not the boxes', () => {
    expect(readingOrder(page.root).map((item) => item.type)).toEqual([
      'navigation',
      'section',
      'heading',
      'columns',
      'column',
      'image',
      'column',
      'text',
      'button',
      'footer',
      'text',
    ]);
    expect(pageFacts(page).counts).toEqual([
      ['navigation', 1],
      ['heading', 1],
      ['image', 1],
      ['text', 2],
      ['button', 1],
    ]);
    expect(pageFacts(page).parts[0]).toBe(menu);
  });

  it('puts issues of the page first, then the others in reading order, grouped by rule', () => {
    const { issues } = pageFacts(page, {
      issues: [
        { ruleId: 'link-href', blockId: 'go' },
        { ruleId: 'image-alt', blockId: 'photo' },
        { ruleId: 'page-one-h1', blockId: 'root', params: { count: 2 } },
        { ruleId: 'link-href', blockId: 'gone' },
      ],
    });
    expect(issues.map((group) => [group.ruleId, group.issues.length])).toEqual([
      ['page-one-h1', 1],
      ['image-alt', 1],
      ['link-href', 2],
    ]);
  });
});

describe('excerpt', () => {
  it('keeps a short text and turns line breaks into pauses', () => {
    expect(excerpt('Hello  world')).toBe('Hello world');
    expect(excerpt('Bread\nCake\n\nPies')).toBe('Bread, Cake, Pies');
    expect(excerpt('One.\nTwo')).toBe('One. Two');
  });

  it('cuts a long text at the last whole word', () => {
    expect(excerpt('Пиша за малките музеи, които открих с учениците си', 30)).toBe(
      'Пиша за малките музеи, които…',
    );
    expect(excerpt('a'.repeat(50), 20)).toBe(`${'a'.repeat(19)}…`);
  });
});

describe('naturalDescription', () => {
  it('uses the rewrite when it works, and the plain description otherwise', async () => {
    expect(await naturalDescription('plain')).toEqual({ text: 'plain', rewritten: false });
    expect(await naturalDescription('plain', async () => ' nicer ')).toEqual({
      text: 'nicer',
      rewritten: true,
    });
    expect(await naturalDescription('plain', async () => '  ')).toEqual({
      text: 'plain',
      rewritten: false,
    });
    expect(
      await naturalDescription('plain', async () => {
        throw new Error('offline');
      }),
    ).toEqual({ text: 'plain', rewritten: false });
  });

  it('does not trust a rewrite that is far longer than the description', async () => {
    expect(await naturalDescription('plain', async () => 'x'.repeat(500))).toEqual({
      text: 'plain',
      rewritten: false,
    });
  });
});
