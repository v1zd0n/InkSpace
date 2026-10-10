import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import { newBlock, registry } from '../index.js';
import { fragmentProblems, pageWith, render } from '../testing.js';

const text = (value: string) => newBlock('text', { id: 'intro', props: { text: value } });

describe('text block', () => {
  it('turns empty lines into paragraphs and single line breaks into <br>', () => {
    expect(render(text('Първи абзац.\nВтори ред.\n\nВтори абзац.'))).toBe(
      '<div class="t-text b-intro"><p>Първи абзац.<br>Втори ред.</p><p>Втори абзац.</p></div>',
    );
  });

  it('renders valid HTML', async () => {
    expect(await fragmentProblems(render(text('Абзац.\n\nОще един.')))).toEqual([]);
  });

  it('escapes user text, also inside line breaks', () => {
    const html = render(text('<script>alert(1)</script>\n<b>x</b>'));
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;<br>&lt;b&gt;x&lt;/b&gt;');
    expect(html).not.toContain('<script>');
  });

  it('keeps Cyrillic and emoji', () => {
    expect(render(text('Здравейте 👋'))).toContain('<p>Здравейте 👋</p>');
  });

  it('warns about empty text', () => {
    const issues = checkA11y(
      pageWith(newBlock('section', { id: 's', children: [text('  ')] })),
      registry,
    );
    expect(issues).toContainEqual({ ruleId: 'text-empty', blockId: 'intro', severity: 'warning' });
  });
});
