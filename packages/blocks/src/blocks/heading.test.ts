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
