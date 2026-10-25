import { describe, expect, it } from 'vitest';

import { checkA11y } from '../a11y.js';
import {
  iconIds,
  iconSvg,
  newBlock,
  parseFaq,
  parseGallery,
  parseStats,
  registry,
} from '../index.js';
import { fragmentProblems, pageWith, render, renderSite } from '../testing.js';

const issuesOf = (...blocks: Parameters<typeof pageWith>) =>
  checkA11y(pageWith(...blocks), registry).map((issue) => issue.ruleId);

describe('a section with a tone, a picture and a height', () => {
  it('renders the picture behind the content as decoration, darkened by default', async () => {
    const section = newBlock('section', {
      id: 'hero',
      props: { label: 'Начало', image: '/media/gora.jpg', height: 'screen' },
      children: [newBlock('heading', { id: 'h', props: { text: 'Добре дошли', level: 1 } })],
    });
    const html = render(section);
    expect(html).toBe(
      '<section class="t-section b-hero t-section--screen t-section--image t-section--overlay-dark" aria-label="Начало">' +
        '<img class="t-section__image" src="/media/gora.jpg" alt="" loading="lazy" decoding="async">' +
        '<div class="t-section__inner"><h1 class="t-heading b-h">Добре дошли</h1></div></section>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
  });

  it('keeps a plain section as it was, and adds the class of its tone', () => {
    expect(render(newBlock('section', { id: 's' }))).toBe(
      '<section class="t-section b-s"></section>',
    );
    expect(render(newBlock('section', { id: 's', props: { tone: 'brand' } }))).toBe(
      '<section class="t-section b-s t-section--brand"></section>',
    );
  });

  it('drops a picture whose address is not allowed, and warns about text on a bare picture', () => {
    const unsafe = newBlock('section', { id: 's', props: { image: 'javascript:alert(1)' } });
    expect(render(unsafe)).toBe('<section class="t-section b-s"></section>');
    expect(
      issuesOf(newBlock('section', { props: { image: '/media/a.jpg', overlay: 'none' } })),
    ).toContain('section-image-contrast');
    expect(
      issuesOf(newBlock('section', { props: { image: '/media/a.jpg', overlay: 'dark' } })),
    ).not.toContain('section-image-contrast');
  });
});

describe('a drawing over a section', () => {
  it('lies over the content as decoration, and refuses unsafe addresses', async () => {
    const section = newBlock('section', {
      id: 's',
      props: { drawing: '/media/doodle.png' },
      children: [newBlock('text', { id: 't', props: { text: 'Здравейте' } })],
    });
    const html = render(section);
    expect(html).toBe(
      '<section class="t-section b-s t-section--drawn"><div class="t-text b-t"><p>Здравейте</p></div>' +
        '<img class="t-section__drawing" src="/media/doodle.png" alt="" decoding="async"></section>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
    expect(render(newBlock('section', { id: 's', props: { drawing: 'javascript:x' } }))).toBe(
      '<section class="t-section b-s"></section>',
    );
  });
});

describe('a card', () => {
  it('holds a picture, a heading, text and a button in a box of its kind', async () => {
    const card = newBlock('card', {
      id: 'c',
      props: { variant: 'outlined' },
      children: [
        newBlock('heading', { id: 'h', props: { text: 'Торти', level: 2 } }),
        newBlock('text', { id: 't', props: { text: 'По поръчка.' } }),
      ],
    });
    const html = render(card);
    expect(html).toMatch(/^<div class="t-card b-c t-card--outlined"><h2/);
    expect(await fragmentProblems(html)).toEqual([]);
    expect(registry.canContain('card', 'heading')).toBe(true);
    expect(registry.canContain('card', 'columns')).toBe(false);
  });
});

describe('a feature', () => {
  it('shows an icon hidden from screen readers and a heading of its level', async () => {
    const html = render(
      newBlock('feature', {
        id: 'f',
        props: { icon: 'truck', title: 'Доставка <бърза>', text: 'Същия ден.' },
      }),
    );
    expect(html).toContain('<svg class="t-feature__svg" viewBox="0 0 24 24"');
    expect(html).toContain('aria-hidden="true" focusable="false"');
    expect(html).toContain('<h3 class="t-feature__title">Доставка &lt;бърза&gt;</h3>');
    expect(await fragmentProblems(html)).toEqual([]);
    expect(registry.get('feature')?.headingLevel?.({ level: 4 })).toBe(4);
  });

  it('draws every icon of the list', () => {
    for (const id of iconIds)
      expect(iconSvg(id, 'x'), id).toMatch(
        /^<svg class="x"[^>]*>(<(path|circle|rect|line|polyline|polygon|ellipse)[^>]*\/>)+<\/svg>$/,
      );
  });
});

describe('a quote', () => {
  it('says who said it, with a photo as decoration', async () => {
    const html = render(
      newBlock('quote', {
        id: 'q',
        props: {
          text: 'Първи абзац.\n\nВтори абзац.',
          author: 'Мария',
          role: 'клиент',
          photo: '/media/m.jpg',
        },
      }),
    );
    expect(html).toBe(
      '<figure class="t-quote b-q"><blockquote class="t-quote__text"><p>Първи абзац.</p><p>Втори абзац.</p></blockquote>' +
        '<figcaption class="t-quote__who"><img class="t-quote__photo" src="/media/m.jpg" alt="" loading="lazy" decoding="async" width="56" height="56">' +
        '<span><span class="t-quote__author">Мария</span><span class="t-quote__role">клиент</span></span></figcaption></figure>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
    expect(issuesOf(newBlock('quote', { props: { author: ' ' } }))).toContain('quote-author');
  });
});

describe('a gallery', () => {
  it('reads one picture per line as "address | description"', () => {
    expect(parseGallery('/a.jpg | Торта\n\n/b.jpg\n | само описание')).toEqual([
      { src: '/a.jpg', alt: 'Торта' },
      { src: '/b.jpg', alt: '' },
    ]);
  });

  it('renders a list of described pictures, and nothing when published empty', async () => {
    const gallery = newBlock('gallery', {
      id: 'g',
      props: { pictures: '/a.jpg | Торта\njavascript:x | Зло', columns: 2, shape: 'wide' },
    });
    const html = render(gallery);
    expect(html).toBe(
      '<ul class="t-gallery b-g t-gallery--2 t-gallery--wide"><li><img src="/a.jpg" alt="Торта" loading="lazy" decoding="async"></li></ul>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
    expect(render(newBlock('gallery', { id: 'e' }))).toBe('');
    expect(render(newBlock('gallery', { id: 'e' }), 'editor')).toContain('t-image__placeholder');
  });

  it('asks for a description of every picture', () => {
    const issues = checkA11y(
      pageWith(newBlock('gallery', { id: 'g', props: { pictures: '/a.jpg\n/b.jpg | Б' } })),
      registry,
    );
    expect(issues).toContainEqual({
      ruleId: 'gallery-alt',
      blockId: 'g',
      severity: 'error',
      params: { count: 1 },
    });
  });
});

describe('questions and answers', () => {
  it('opens each answer with native details', async () => {
    expect(parseFaq('Кога? | Утре\nКъде?')).toEqual([
      { question: 'Кога?', answer: 'Утре' },
      { question: 'Къде?', answer: '' },
    ]);
    const html = render(newBlock('faq', { id: 'f', props: { items: 'Кога? | Утре <рано>' } }));
    expect(html).toBe(
      '<div class="t-faq b-f"><details class="t-faq__item"><summary>Кога?</summary><p>Утре &lt;рано&gt;</p></details></div>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
    expect(issuesOf(newBlock('faq', { props: { items: 'Кога?' } }))).toContain('faq-answer');
  });
});

describe('numbers', () => {
  it('are a description list with the number as the value', async () => {
    expect(parseStats('12 | години\n300')).toEqual([
      { value: '12', label: 'години' },
      { value: '300', label: '' },
    ]);
    const html = render(newBlock('stats', { id: 's', props: { items: '12 | години' } }));
    expect(html).toBe(
      '<dl class="t-stats b-s"><div class="t-stats__item"><dt>години</dt><dd>12</dd></div></dl>',
    );
    expect(await fragmentProblems(html)).toEqual([]);
    expect(issuesOf(newBlock('stats', { props: { items: '300' } }))).toContain('stats-label');
  });
});

describe('a divider', () => {
  it('is a separator of its look', async () => {
    const html = render(newBlock('divider', { id: 'd', props: { look: 'wave' } }));
    expect(html).toBe('<hr class="t-divider b-d t-divider--wave">');
    expect(await fragmentProblems(html)).toEqual([]);
  });
});

describe('a whole page of the new blocks', () => {
  it('is a valid document', async () => {
    const page = pageWith(
      newBlock('section', {
        props: { tone: 'dark', height: 'tall' },
        children: [
          newBlock('heading', { props: { text: 'Пекарна', level: 1 } }),
          newBlock('stats', {}),
          newBlock('columns', {
            children: [
              newBlock('column', {
                children: [newBlock('card', { children: [newBlock('feature', {})] })],
              }),
              newBlock('column', { children: [newBlock('quote', {})] }),
            ],
          }),
          newBlock('faq', {}),
          newBlock('divider', {}),
        ],
      }),
    );
    const { documentProblems } = await import('../testing.js');
    expect(await documentProblems(renderSite(page))).toEqual([]);
  });
});
