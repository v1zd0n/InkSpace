import { describe, expect, it } from 'vitest';

import {
  depthOf,
  type DocNode,
  docText,
  excerptOf,
  mediaOf,
  postBodySchema,
  renderPostBody,
  safeHref,
  slugify,
} from './index.js';

const text = (value: string, marks?: DocNode['marks']): DocNode => ({
  type: 'text',
  text: value,
  ...(marks && { marks }),
});
const paragraph = (...content: DocNode[]): DocNode => ({ type: 'paragraph', content });
const doc = (...content: DocNode[]) => ({ type: 'doc' as const, content });

describe('postBodySchema', () => {
  it('takes what the editor writes, nodes it does not know included', () => {
    const body = doc(
      paragraph(text('Здравейте')),
      { type: 'heading', attrs: { level: 2 }, content: [text('Част')] },
      { type: 'table', content: [] },
    );
    expect(postBodySchema.parse(body)).toEqual(body);
    expect(postBodySchema.parse({ type: 'doc' })).toEqual({ type: 'doc' });
  });

  it('refuses what is not a document', () => {
    expect(postBodySchema.safeParse({ type: 'paragraph' }).success).toBe(false);
    expect(postBodySchema.safeParse({ type: 'doc', content: [{ text: 'no type' }] }).success).toBe(
      false,
    );
    expect(postBodySchema.safeParse('<p>html</p>').success).toBe(false);
  });
});

describe('docText and excerptOf', () => {
  const body = doc(
    { type: 'heading', attrs: { level: 2 }, content: [text('Под улицата')] },
    paragraph(text('Само северната '), text('част', [{ type: 'bold' }]), text(' се вижда.')),
    paragraph(text('Ред'), { type: 'hardBreak' }, text('нов ред.')),
  );

  it('reads the text on one line, blocks apart', () => {
    expect(docText(body)).toBe('Под улицата Само северната част се вижда. Ред нов ред.');
    expect(docText(doc())).toBe('');
  });

  it('keeps a short text whole and cuts a long one at a word, with an ellipsis', () => {
    expect(excerptOf(body)).toBe(docText(body));
    const long = doc(paragraph(text('дума, '.repeat(60))));
    const excerpt = excerptOf(long);
    expect(excerpt.length).toBeLessThanOrEqual(160);
    expect(excerpt).toMatch(/дума…$/);
  });
});

describe('depthOf and mediaOf', () => {
  it('measures how deep a document nests', () => {
    expect(depthOf(doc(paragraph(text('а'))))).toBe(3);
    expect(depthOf(doc())).toBe(1);
  });

  it("lists the site's own pictures once, not pictures elsewhere", () => {
    const image = (src: string): DocNode => ({ type: 'image', attrs: { src, alt: 'x' } });
    expect(
      mediaOf(
        doc(
          image('/media/a.jpg'),
          image('https://example.bg/b.jpg'),
          image('/media/a.jpg'),
          image('/media/../secret'),
        ),
      ),
    ).toEqual(['a.jpg']);
  });
});

describe('slugify', () => {
  it('writes Bulgarian titles in Latin, by the Transliteration Act', () => {
    expect(slugify('Римският стадион в Пловдив')).toBe('rimskiyat-stadion-v-plovdiv');
    expect(slugify('История на България')).toBe('istoria-na-bulgaria');
    expect(slugify('Щастие и юли – 2026!')).toBe('shtastie-i-yuli-2026');
    expect(slugify('Мой край')).toBe('moy-kray');
  });

  it('keeps whole words up to 80 characters, and gives "post" for nothing', () => {
    const slug = slugify('дълга '.repeat(30));
    expect(slug.length).toBeLessThanOrEqual(80);
    expect(slug).toMatch(/^(dalga-)*dalga$/);
    expect(slugify('!!! ???')).toBe('post');
  });
});

describe('safeHref', () => {
  it('keeps web, email, phone and same-site addresses', () => {
    for (const href of [
      'https://a.bg',
      'http://a.bg',
      'mailto:a@b.bg',
      'tel:+359',
      '/za-nas',
      '#top',
    ]) {
      expect(safeHref(href)).toBe(href);
    }
  });

  it('drops scripts, data and addresses of other sites without a scheme', () => {
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', '', 3]) {
      expect(safeHref(href)).toBeNull();
    }
  });
});

describe('renderPostBody', () => {
  it('writes the text as HTML: headings, lists, quotes, pictures, marks and links', () => {
    const html = renderPostBody(
      doc(
        { type: 'heading', attrs: { level: 2 }, content: [text('Част')] },
        { type: 'heading', attrs: { level: 1 }, content: [text('Голяма')] },
        { type: 'heading', attrs: { level: 4 }, content: [text('Малка')] },
        paragraph(
          text('Вижте '),
          text('картата', [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://m.bg' } }]),
          text(' и '),
          text('нас', [{ type: 'italic' }, { type: 'link', attrs: { href: '/za-nas' } }]),
        ),
        {
          type: 'bulletList',
          content: [{ type: 'listItem', content: [paragraph(text('едно'))] }],
        },
        {
          type: 'orderedList',
          attrs: { start: 3 },
          content: [{ type: 'listItem', content: [paragraph(text('три'))] }],
        },
        { type: 'blockquote', content: [paragraph(text('Цитат'))] },
        { type: 'image', attrs: { src: '/media/a.jpg', alt: ' Стадионът ' } },
        { type: 'image', attrs: { src: '/media/b.jpg', alt: 'шарка', decorative: true } },
        paragraph(),
      ),
    );
    expect(html.split('\n')).toEqual([
      '<h2>Част</h2>',
      '<h2>Голяма</h2>',
      '<h3>Малка</h3>',
      '<p>Вижте <strong><a href="https://m.bg" rel="noopener">картата</a></strong> и <em><a href="/za-nas">нас</a></em></p>',
      '<ul><li><p>едно</p></li></ul>',
      '<ol start="3"><li><p>три</p></li></ol>',
      '<blockquote><p>Цитат</p></blockquote>',
      '<img src="/media/a.jpg" alt="Стадионът" loading="lazy">',
      '<img src="/media/b.jpg" alt="" loading="lazy">',
      '',
    ]);
  });

  it('can never put a script on the site', () => {
    const html = renderPostBody(
      doc(
        paragraph(text('<script>alert(1)</script>')),
        paragraph(text('клик', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }])),
        { type: 'image', attrs: { src: 'javascript:alert(1)', alt: 'x' } },
        { type: 'image', attrs: { src: '/media/a.jpg', alt: '"><script>' } },
        { type: 'iframe', attrs: { src: 'https://evil.example' }, content: [text('текст')] },
      ),
    );
    expect(html).not.toMatch(/<script|javascript:|<iframe/);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('<p>клик</p>');
    expect(html).toContain('alt="&quot;&gt;&lt;script&gt;"');
    expect(html).toContain('текст');
  });
});
