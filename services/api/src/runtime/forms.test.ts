import { newBlock } from '@ssb/blocks';
import { createPage, defaultTokens, type Site } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { formAction, withFormActions } from './forms.js';

const key = `site_${'a'.repeat(22)}`;

function siteWith(...blocks: ReturnType<typeof newBlock>[]): Site {
  const page = createPage({ id: 'home', title: 'Начало' });
  return {
    settings: { name: 'Сайт', language: 'bg' },
    tokens: defaultTokens,
    pages: [{ ...page, root: { ...page.root, children: blocks } }],
  };
}

describe('formAction', () => {
  it('is the runtime endpoint of the site with the block as the form id', () => {
    expect(formAction('http://127.0.0.1:3002/', key, 'form 1')).toBe(
      `http://127.0.0.1:3002/sites/${key}/m/contact-form/submit?formId=form%201`,
    );
  });
});

describe('withFormActions', () => {
  it('points every contact form, also inside sections, at the runtime', () => {
    const form = newBlock('contact-form', { id: 'contact' });
    const section = newBlock('section', { id: 'end', children: [form] });
    const site = siteWith(section);
    const built = withFormActions(site, 'https://forms.example.bg', key);
    const inner = built.pages[0]!.root.children[0]!.children[0]!;
    expect(inner.props.action).toBe(
      `https://forms.example.bg/sites/${key}/m/contact-form/submit?formId=contact`,
    );
    // The saved site is not changed.
    expect(site.pages[0]!.root.children[0]!.children[0]!.props.action).toBeUndefined();
  });

  it('keeps an address the author typed and leaves other blocks alone', () => {
    const own = newBlock('contact-form', {
      id: 'own',
      props: { submitLabel: 'Изпрати', action: 'https://formspree.io/f/abc' },
    });
    const heading = newBlock('heading', { id: 'title', props: { level: 1, text: 'Здравейте' } });
    const built = withFormActions(siteWith(own, heading), 'https://forms.example.bg', key);
    const [form, title] = built.pages[0]!.root.children;
    expect(form!.props.action).toBe('https://formspree.io/f/abc');
    expect(title!.props).toEqual(heading.props);
  });
});
