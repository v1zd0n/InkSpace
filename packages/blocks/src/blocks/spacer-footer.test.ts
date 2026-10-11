import { describe, expect, it } from 'vitest';

import { newBlock } from '../index.js';
import { documentProblems, fragmentProblems, render } from '../testing.js';

describe('spacer block', () => {
  it('renders empty space that screen readers skip', () => {
    expect(render(newBlock('spacer', { id: 'gap', props: { size: 'lg' } }))).toBe(
      '<div class="t-spacer b-gap t-spacer--lg" aria-hidden="true"></div>',
    );
  });

  it('renders valid HTML', async () => {
    expect(await fragmentProblems(render(newBlock('spacer', { id: 'gap' })))).toEqual([]);
  });

  it('only accepts the listed sizes', () => {
    expect(render(newBlock('spacer', { id: 'gap', props: { size: '100px' } }))).toBe(
      '<!-- block with invalid settings -->',
    );
  });
});

describe('footer block', () => {
  const footer = newBlock('footer', {
    id: 'foot',
    props: { text: '© 2026 Мария' },
    children: [
      newBlock('button', {
        id: 'mail',
        props: { label: 'Пишете ми', href: 'mailto:maria@primer.bg' },
      }),
    ],
  });

  it('renders a footer with its content and the bottom line last', () => {
    expect(render(footer)).toBe(
      '<footer class="t-footer b-foot"><a class="t-button b-mail t-button--primary" href="mailto:maria@primer.bg">Пишете ми</a><p class="t-footer__text">© 2026 Мария</p></footer>',
    );
  });

  it('renders valid HTML', async () => {
    // A footer belongs outside <main>, so it is checked in a page of its own.
    expect(
      await documentProblems(
        `<!doctype html>\n<html lang="bg">\n<head>\n<meta charset="utf-8">\n<title>Тест</title>\n</head>\n<body>\n<main><h1>Начало</h1></main>\n${render(footer)}\n</body>\n</html>\n`,
      ),
    ).toEqual([]);
  });

  it('escapes the bottom line', () => {
    expect(render(newBlock('footer', { id: 'f', props: { text: '<i>x</i>' } }))).toContain(
      '&lt;i&gt;x&lt;/i&gt;',
    );
  });
});
