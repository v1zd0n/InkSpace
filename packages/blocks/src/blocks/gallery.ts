import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export interface GalleryPicture {
  src: string;
  alt: string;
}

/**
 * The pictures of a gallery, one per line as "address | description" (a plain list people can
 * edit in one text field). A line without a description keeps an empty one, which the
 * accessibility check reports.
 */
export function parseGallery(text: string): GalleryPicture[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bar = line.indexOf('|');
      if (bar === -1) return { src: line, alt: '' };
      return { src: line.slice(0, bar).trim(), alt: line.slice(bar + 1).trim() };
    })
    .filter((picture) => picture.src);
}

/** Pictures in a tidy grid: of a portfolio, a menu, a trip, the rooms of a guest house. */
export default defineBlock({
  type: 'gallery',
  category: 'content',
  props: z.object({
    pictures: z.string().max(8000).describe('pictures').meta({ control: 'textarea' }),
    columns: z.number().int().min(2).max(4).describe('columns'),
    shape: z.enum(['square', 'wide', 'tall', 'natural']).describe('shape'),
  }),
  defaults: { pictures: '', columns: 3, shape: 'square' },
  allowedChildren: [],
  styles: ['gap', 'borderRadius', 'hidden'],
  render: (block, ctx) => {
    const { columns, shape } = block.props;
    const items = parseGallery(block.props.pictures)
      .map(({ src, alt }) => {
        const url = ctx.url(src);
        if (!url) return '';
        return `<li><img src="${ctx.esc(url)}" alt="${ctx.esc(alt)}" loading="lazy" decoding="async"></li>`;
      })
      .filter(Boolean);
    if (items.length === 0) {
      if (ctx.mode === 'publish') return '';
      return `<div class="${ctx.cls(block)}"${ctx.attrs(block)}><div class="t-image__placeholder">${ctx.esc(ctx.strings.imagePlaceholder)}</div></div>`;
    }
    return `<ul class="${ctx.cls(block, `t-gallery--${columns}`, `t-gallery--${shape}`)}"${ctx.attrs(block)}>${items.join('')}</ul>`;
  },
  css: [
    ':where(.t-gallery) { display: grid; grid-template-columns: repeat(var(--gallery-columns, 3), minmax(0, 1fr)); gap: var(--space-3); margin: 0 0 var(--space-4); padding: 0; list-style: none; }',
    ':where(.t-gallery--2) { --gallery-columns: 2; }',
    ':where(.t-gallery--4) { --gallery-columns: 4; }',
    ':where(.t-gallery img) { width: 100%; height: 100%; object-fit: cover; border-radius: var(--radius-md); }',
    ':where(.t-gallery--square img) { aspect-ratio: 1; }',
    ':where(.t-gallery--wide img) { aspect-ratio: 4 / 3; }',
    ':where(.t-gallery--tall img) { aspect-ratio: 3 / 4; }',
    ':where(.t-gallery--natural img) { height: auto; }',
    '@media (max-width: 767px) { :where(.t-gallery) { --gallery-columns: 2; } }',
  ].join('\n'),
  a11y: [
    {
      id: 'gallery-alt',
      check: (block) => {
        const missing = parseGallery(block.props.pictures).filter((picture) => !picture.alt).length;
        return missing ? { severity: 'error', params: { count: missing } } : null;
      },
    },
    {
      id: 'gallery-empty',
      check: (block) =>
        parseGallery(block.props.pictures).length ? null : { severity: 'warning' },
    },
  ],
  sketch: [],
  docs: {
    purpose: 'Several pictures in a grid, each with its own description.',
    whenToUse:
      'For a portfolio, a menu, the rooms of a place or a trip. One picture per line: "address | description".',
    example: {
      pictures: '/media/torta.jpg | Шоколадова торта с ягоди\n/media/hlyab.jpg | Пълнозърнест хляб',
      columns: 3,
      shape: 'square',
    },
  },
  labels: {
    bg: {
      name: 'Галерия',
      description: 'Няколко снимки в мрежа, всяка с описание.',
      props: {
        pictures: {
          label: 'Снимки',
          help: 'По една на ред: адрес | описание, например „/media/torta.jpg | Торта с ягоди“.',
        },
        columns: { label: 'Колони', help: 'На телефон винаги две.' },
        shape: {
          label: 'Форма на снимките',
          options: { square: 'Квадратни', wide: 'Широки', tall: 'Високи', natural: 'Каквито са' },
        },
      },
    },
    en: {
      name: 'Gallery',
      description: 'Several pictures in a grid, each with a description.',
      props: {
        pictures: {
          label: 'Pictures',
          help: 'One per line: address | description, for example “/media/cake.jpg | Strawberry cake”.',
        },
        columns: { label: 'Columns', help: 'Always two on phones.' },
        shape: {
          label: 'Shape of the pictures',
          options: { square: 'Square', wide: 'Wide', tall: 'Tall', natural: 'As they are' },
        },
      },
    },
  },
});
