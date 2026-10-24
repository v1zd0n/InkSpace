import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export default defineBlock({
  type: 'image',
  category: 'content',
  props: z.object({
    src: z.string().max(2048).describe('src').meta({ control: 'image' }),
    alt: z.string().max(250).describe('alt'),
    decorative: z.boolean().describe('decorative'),
    caption: z.string().max(300).optional().describe('caption'),
  }),
  defaults: { src: '', alt: '', decorative: false },
  allowedChildren: [],
  styles: ['borderRadius', 'maxWidth', 'hidden'],
  render: (block, ctx) => {
    const { alt, caption, decorative } = block.props;
    const src = ctx.url(block.props.src);
    if (!src && ctx.mode === 'publish') return '';

    // A decorative image gets an empty alt, so screen readers skip it.
    const image = src
      ? `<img src="${ctx.esc(src)}" alt="${decorative ? '' : ctx.esc(alt)}" loading="lazy" decoding="async">`
      : `<div class="t-image__placeholder">${ctx.esc(ctx.strings.imagePlaceholder)}</div>`;
    const figcaption = caption?.trim() ? `<figcaption>${ctx.esc(caption.trim())}</figcaption>` : '';
    return `<figure class="${ctx.cls(block)}"${ctx.attrs(block)}>${image}${figcaption}</figure>`;
  },
  css: [
    ':where(.t-image) { margin: 0; }',
    ':where(.t-image img) { width: 100%; border-radius: var(--radius-md); }',
    ':where(.t-image figcaption) { margin-top: var(--space-2); font-size: var(--text-sm); }',
    ':where(.t-image__placeholder) { display: grid; place-items: center; min-height: 12rem; padding: var(--space-4); border: 2px dashed currentColor; border-radius: var(--radius-md); }',
  ].join('\n'),
  a11y: [
    {
      id: 'image-alt',
      check: (block) =>
        block.props.decorative || block.props.alt.trim() ? null : { severity: 'error' },
    },
    {
      id: 'image-src',
      check: (block) => (block.props.src.trim() ? null : { severity: 'warning' }),
    },
  ],
  sketch: [
    { shape: 'rectangle', contains: 'x', score: 0.95 },
    // A small circle: a round photo of a person (avatar) or an icon.
    { shape: 'circle', size: 'small', score: 0.6 },
  ],
  docs: {
    purpose: 'A photo or picture, with a short description for people who cannot see it.',
    whenToUse:
      'Always describe what the image shows in alt; mark it decorative only if it carries no information.',
    example: { src: '/media/klas.jpg', alt: 'Учениците пред музея', decorative: false },
  },
  labels: {
    bg: {
      name: 'Снимка',
      description: 'Снимка или картинка с кратко описание.',
      props: {
        src: {
          label: 'Адрес на снимката',
          help: 'Например https://primer.bg/snimka.jpg или /media/snimka.jpg.',
        },
        alt: {
          label: 'Описание на снимката',
          help: 'Какво се вижда на снимката — за хората, които не я виждат.',
        },
        decorative: {
          label: 'Само за украса',
          help: 'Включете, ако снимката не носи информация. Тогава екранните четци я пропускат.',
        },
        caption: { label: 'Надпис под снимката' },
      },
    },
    en: {
      name: 'Image',
      description: 'A photo or picture with a short description.',
      props: {
        src: {
          label: 'Image address',
          help: 'For example https://example.com/photo.jpg or /media/photo.jpg.',
        },
        alt: {
          label: 'Image description',
          help: 'What the image shows, for people who cannot see it.',
        },
        decorative: {
          label: 'Decorative only',
          help: 'Turn on if the image carries no information. Screen readers then skip it.',
        },
        caption: { label: 'Caption' },
      },
    },
  },
});
