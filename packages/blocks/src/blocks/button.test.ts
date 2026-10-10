import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import { newBlock, registry } from '../index.js';
import { fragmentProblems, pageWith, render } from '../testing.js';

const button = (props: Record<string, unknown>) => newBlock('button', { id: 'cta', props });

function issuesOf(props: Record<string, unknown>) {
  const page = pageWith(newBlock('section', { id: 's', children: [button(props)] }));
  return checkA11y(page, registry).filter((issue) => issue.blockId === 'cta');
}

describe('button block', () => {
  it('renders a link styled as a button', () => {
    expect(render(button({ label: 'Свържи се с мен', href: '#kontakt' }))).toBe(
      '<a class="t-button b-cta t-button--primary" href="#kontakt">Свържи се с мен</a>',
    );
  });

  it('renders valid HTML, also when it opens a new tab', async () => {
    const html = render(button({ label: 'Блогът ми', href: 'https://primer.bg', newTab: true }));
    expect(html).toContain('target="_blank" rel="noopener noreferrer"');
    expect(html).toContain('<span class="visually-hidden"> (отваря се в нов раздел)</span>');
    expect(await fragmentProblems(html)).toEqual([]);
  });

  it('escapes the label and the address', () => {
    const html = render(button({ label: '<b>x</b>', href: '/?a="b"' }));
    expect(html).toContain('href="/?a=&quot;b&quot;"');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('keeps a phone number on one line', async () => {
    const html = render(button({ label: 'Обадете се: 0431 6 23 45', href: 'tel:+35943162345' }));
    expect(html).toContain('>Обадете&nbsp;се:&nbsp;0431&nbsp;6&nbsp;23&nbsp;45</a>');
    expect(await fragmentProblems(html)).toEqual([]);
  });

  it('is plain text, not a link, when the address is unsafe', () => {
    expect(render(button({ label: 'Натисни', href: 'javascript:alert(1)' }))).toBe(
      '<span class="t-button b-cta t-button--primary">Натисни</span>',
    );
  });

  it('reports a button that leads nowhere', () => {
    expect(issuesOf({ label: 'Свържи се', href: '#' })).toContainEqual({
      ruleId: 'link-href',
      blockId: 'cta',
      severity: 'error',
    });
    expect(issuesOf({ label: 'Свържи се', href: 'javascript:void(0)' })).toHaveLength(1);
  });

  it('warns about labels that do not say where the button leads', () => {
    expect(issuesOf({ label: 'Тук', href: '/za-men' })).toEqual([
      { ruleId: 'link-text', blockId: 'cta', severity: 'warning', params: { text: 'Тук' } },
    ]);
    expect(issuesOf({ label: 'Прочети за мен', href: '/za-men' })).toEqual([]);
  });
});
