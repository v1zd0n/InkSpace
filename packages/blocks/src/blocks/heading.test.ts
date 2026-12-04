import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import { newBlock, registry } from '../index.js';
import { fragmentProblems, pageWith, render } from '../testing.js';

const heading = (text: string, level: number, id = 'title') =>
  newBlock('heading', { id, props: { text, level } });

describe('heading block', () => {
  it('renders an h element of its level', () => {
    expect(render(heading('Моята история', 1))).toBe(
      '<h1 class="t-heading b-title">Моята история</h1>',
    );
    expect(render(heading('За мен', 3))).toBe('<h3 class="t-heading b-title">За мен</h3>');
  });

  it('renders valid HTML', async () => {
    expect(await fragmentProblems(render(heading('Моята история', 2)))).toEqual([]);
  });

  it('escapes user text', () => {
    const html = render(heading('<img src=x onerror=alert(1)>', 2));
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img');
  });

  it('marks the block for the editor only in editor mode', () => {
    expect(render(heading('Здравей', 2), 'editor')).toContain('data-block-id="title"');
    expect(render(heading('Здравей', 2))).not.toContain('data-block-id');
  });

  it('warns when a heading level is skipped or the page does not start with level 1', () => {
    const page = pageWith(
      newBlock('section', {
        id: 'hero',
        children: [heading('Моята история', 2, 'first'), heading('Подробности', 4, 'deep')],
      }),
    );
    const issues = checkA11y(page, registry).filter((issue) => issue.ruleId === 'heading-order');
    expect(issues).toEqual([
      {
        ruleId: 'heading-order',
        blockId: 'first',
        severity: 'warning',
        params: { expected: 1, actual: 2 },
      },
      {
        ruleId: 'heading-order',
        blockId: 'deep',
        severity: 'warning',
        params: { expected: 3, actual: 4 },
      },
    ]);
  });

  it('accepts a page whose headings go down one level at a time', () => {
    const page = pageWith(
      newBlock('section', {
        id: 'hero',
        children: [
          heading('Моята история', 1, 'h1'),
          heading('Детство', 2, 'h2'),
          heading('Училище', 3, 'h3'),
          heading('Работа', 2, 'h2b'),
        ],
      }),
    );
    expect(checkA11y(page, registry).filter((issue) => issue.ruleId === 'heading-order')).toEqual(
      [],
    );
  });
});

describe('heading block: a line above it and an accent word', () => {
  const styled = (props: Record<string, unknown>, id = 'title') =>
    newBlock('heading', { id, props: { text: 'Хлябът на нашата улица', level: 1, ...props } });

  it('puts the line above the title in an hgroup, outside the heading itself', async () => {
    const html = render(styled({ eyebrow: 'Пекарна от 1998' }), 'editor');
    expect(html).toBe(
      '<hgroup class="t-heading b-title t-heading--group" data-block-id="title" data-block-type="heading">' +
        '<p class="t-heading__eyebrow">Пекарна от 1998</p>' +
        '<h1 class="t-heading__title">Хлябът на нашата улица</h1></hgroup>',
    );
    expect(await fragmentProblems(render(styled({ eyebrow: 'Пекарна от 1998' })))).toEqual([]);
  });

  it('wraps the first accent word in its style, and only words the text has', () => {
    expect(render(styled({ accent: 'нашата улица' }))).toBe(
      '<h1 class="t-heading b-title">Хлябът на <em class="t-heading__accent t-heading__accent--script">нашата улица</em></h1>',
    );
    expect(render(styled({ accent: ' Хлябът ', accentStyle: 'highlight' }))).toContain(
      '<em class="t-heading__accent t-heading__accent--highlight">Хлябът</em> на нашата',
    );
    expect(render(styled({ accent: 'морето' }))).toBe(
      '<h1 class="t-heading b-title">Хлябът на нашата улица</h1>',
    );
  });

  it('escapes the words around and inside the accent', async () => {
    const html = render(
      newBlock('heading', {
        id: 'x',
        props: { text: 'A <b>bold</b> & "loud" day', level: 2, accent: '<b>bold</b>' },
      }),
    );
    expect(html).toContain(
      'A <em class="t-heading__accent t-heading__accent--script">&lt;b&gt;bold&lt;/b&gt;</em> &amp;',
    );
    expect(html).not.toContain('<b>');
    expect(await fragmentProblems(html)).toEqual([]);
  });

  it('counts in the page outline with its own level', () => {
    expect(registry.get('heading')?.headingLevel?.({ text: 'x', level: 3 })).toBe(3);
  });
});
