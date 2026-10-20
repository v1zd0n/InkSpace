import { describe, expect, it } from 'vitest';

import { addCategory } from './CategoriesField';
import { linkProblem, normalizeLink } from './LinkDialog';
import {
  asPostBody,
  type DocNode,
  docText,
  emptyDoc,
  excerptOf,
  imagesWithoutAlt,
  wordCount,
} from './posts';

const text = (value: string): DocNode => ({ type: 'text', text: value });

const doc: DocNode = {
  type: 'doc',
  content: [
    { type: 'heading', attrs: { level: 2 }, content: [text('Под улицата')] },
    {
      type: 'paragraph',
      content: [
        text('Само северната '),
        { type: 'text', text: 'част', marks: [{ type: 'bold' }] },
        { type: 'hardBreak' },
        text('се вижда.'),
      ],
    },
    { type: 'image', attrs: { src: '/a.jpg', alt: 'Стадионът' } },
    { type: 'image', attrs: { src: '/b.jpg', alt: '', decorative: true } },
    { type: 'image', attrs: { src: '/c.jpg', alt: ' ' } },
    {
      type: 'bulletList',
      content: [{ type: 'listItem', content: [{ type: 'paragraph', content: [text('Едно')] }] }],
    },
  ],
};

describe('the text of a post', () => {
  it('reads the document as one line, blocks apart', () => {
    expect(docText(doc)).toBe('Под улицата Само северната част се вижда. Едно');
    expect(wordCount(doc)).toBe(8);
    expect(docText(emptyDoc())).toBe('');
  });

  it('makes a short description from its start, at a whole word', () => {
    expect(excerptOf(doc)).toBe('Под улицата Само северната част се вижда. Едно');
    expect(excerptOf(doc, 25)).toBe('Под улицата Само…');
  });

  it('counts the pictures that show something but have no description', () => {
    expect(imagesWithoutAlt(doc)).toBe(1);
  });

  it('goes to the API as a document, and only as one', () => {
    expect(asPostBody(emptyDoc())).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(() => asPostBody({ type: 'paragraph' })).toThrow('A post is a document');
  });
});

describe('categories of a post', () => {
  it('are added trimmed, once whatever the capitals, at most ten', () => {
    expect(addCategory(['Пловдив'], '  Музеи ')).toEqual({
      list: ['Пловдив', 'Музеи'],
      problem: null,
    });
    expect(addCategory(['Пловдив'], 'пловдив').problem).toBe('twice');
    expect(addCategory([], '   ').problem).toBe('empty');
    expect(addCategory([], 'x'.repeat(41)).problem).toBe('tooLong');
    const ten = Array.from({ length: 10 }, (_, index) => `К${index}`);
    expect(addCategory(ten, 'Нова').problem).toBe('tooMany');
  });
});

describe('links in posts', () => {
  it('take web pages, emails, phones and the site’s own addresses', () => {
    expect(linkProblem('https://primer.bg/za-nas')).toBeNull();
    expect(linkProblem('mailto:maria@primer.bg')).toBeNull();
    expect(linkProblem('tel:+359 888 123 456')).toBeNull();
    expect(linkProblem('/blog/rimskiyat-stadion')).toBeNull();
    expect(linkProblem('#kontakti')).toBeNull();
    expect(linkProblem('javascript:alert(1)')).toBe('unsafe');
    expect(linkProblem('  ')).toBe('empty');
  });

  it('turn what people write into an address', () => {
    expect(normalizeLink('primer.bg')).toBe('https://primer.bg');
    expect(normalizeLink('maria@primer.bg')).toBe('mailto:maria@primer.bg');
    expect(normalizeLink(' https://primer.bg ')).toBe('https://primer.bg');
    expect(normalizeLink('/za-nas')).toBe('/za-nas');
  });
});
