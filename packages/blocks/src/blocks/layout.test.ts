import { describe, expect, it } from 'vitest';

import { newBlock } from '../index.js';
import { fragmentProblems, render } from '../testing.js';

describe('section block', () => {
  it('renders a section with its children', () => {
    const section = newBlock('section', {
      id: 'about',
      children: [newBlock('heading', { id: 'h', props: { text: 'За мен', level: 2 } })],
    });
    expect(render(section)).toBe(
      '<section class="t-section b-about"><h2 class="t-heading b-h">За мен</h2></section>',
    );
  });

  it('becomes a named region with an anchor when it has a label and an address', async () => {
    const section = newBlock('section', {
      id: 'contact',
      props: { label: 'Контакти', anchor: 'kontakt' },
    });
    const html = render(section);
    expect(html).toBe(
      '<section class="t-section b-contact" id="kontakt" aria-label="Контакти"></section>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
  });

  it('escapes the label', () => {
    const section = newBlock('section', { id: 's', props: { label: '"><script>' } });
    expect(render(section)).toContain('aria-label="&quot;&gt;&lt;script&gt;"');
  });

  it('refuses an anchor that is not a simple address or is taken by the main content', () => {
    expect(render(newBlock('section', { id: 's', props: { anchor: 'Bad Anchor' } }))).toBe(
      '<!-- block with invalid settings -->',
    );
    expect(render(newBlock('section', { id: 's', props: { anchor: 'main' } }))).toBe(
      '<!-- block with invalid settings -->',
    );
  });
});

describe('columns and column blocks', () => {
  const row = newBlock('columns', {
    id: 'row',
    children: [
      newBlock('column', {
        id: 'left',
        children: [newBlock('text', { id: 't', props: { text: 'Ляво' } })],
      }),
      newBlock('column', { id: 'right' }),
    ],
  });

  it('render a grid row with its columns', () => {
    expect(render(row)).toBe(
      '<div class="t-columns b-row"><div class="t-column b-left"><div class="t-text b-t"><p>Ляво</p></div></div><div class="t-column b-right"></div></div>',
    );
  });

  it('render valid HTML', async () => {
    expect(await fragmentProblems(render(row))).toEqual([]);
  });

  it('start a new column at half the width', () => {
    expect(newBlock('column').style).toEqual({ base: { span: 6 } });
  });
});
