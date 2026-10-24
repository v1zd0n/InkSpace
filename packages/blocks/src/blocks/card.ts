import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export const cardVariants = ['raised', 'outlined', 'tinted', 'plain'] as const;

/**
 * A card: a box that holds a picture, a heading, some text and a button together, for a service,
 * a product, a price or a person. Put cards in columns to set them side by side.
 */
export default defineBlock({
  type: 'card',
  category: 'content',
  props: z.object({
    variant: z.enum(cardVariants).describe('variant'),
  }),
  defaults: { variant: 'raised' },
  allowedChildren: [
    'heading',
    'text',
    'image',
    'button',
    'feature',
    'quote',
    'stats',
    'spacer',
    'divider',
  ],
  styles: ['backgroundColor', 'color', 'textAlign', 'padding', 'borderRadius', 'hidden'],
  render: (block, ctx) =>
    `<div class="${ctx.cls(block, `t-card--${block.props.variant}`)}"${ctx.attrs(block)}>${ctx.children(block)}</div>`,
  css: [
    ':where(.t-card) { display: flex; flex-direction: column; gap: var(--space-3); height: 100%; padding: var(--space-6); border-radius: var(--radius-lg); }',
    ':where(.t-card > :last-child) { margin-bottom: 0; }',
    ':where(.t-card .t-image:first-child) { margin: calc(var(--space-6) * -1) calc(var(--space-6) * -1) var(--space-2); }',
    ':where(.t-card .t-image:first-child img) { border-radius: var(--radius-lg) var(--radius-lg) 0 0; aspect-ratio: 16 / 10; object-fit: cover; }',
    ':where(.t-card .t-button) { margin-top: auto; align-self: flex-start; }',
    ':where(.t-card--raised) { background: var(--color-background); box-shadow: 0 1px 2px rgb(0 0 0 / 6%), 0 12px 32px -12px rgb(0 0 0 / 22%); }',
    ':where(.t-card--outlined) { background: var(--color-background); border: 2px solid color-mix(in srgb, var(--color-text) 14%, transparent); }',
    ':where(.t-card--tinted) { background: color-mix(in srgb, var(--color-primary) 10%, var(--color-background)); }',
    ':where(.t-card--plain) { padding: 0; }',
    ':where(.t-card--plain .t-image:first-child) { margin: 0 0 var(--space-2); }',
    ':where(.t-card--plain .t-image:first-child img) { border-radius: var(--radius-lg); }',
    // On a dark band a card stays a light island, with the page's own colours.
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-card--raised, .t-card--outlined) { color: var(--color-text); }',
  ].join('\n'),
  a11y: [],
  sketch: [],
  docs: {
    purpose: 'A box that keeps a picture, a heading, text and a button together.',
    whenToUse:
      'For services, products, prices, team members or articles; put two to four cards in columns. Start the card with its picture and its heading.',
    example: { variant: 'raised' },
  },
  labels: {
    bg: {
      name: 'Карта',
      description: 'Кутия със снимка, заглавие, текст и бутон – за услуга, продукт или човек.',
      props: {
        variant: {
          label: 'Вид',
          options: {
            raised: 'Повдигната (със сянка)',
            outlined: 'С рамка',
            tinted: 'Оцветена',
            plain: 'Без рамка',
          },
        },
      },
    },
    en: {
      name: 'Card',
      description:
        'A box with a picture, a heading, text and a button – for a service, a product or a person.',
      props: {
        variant: {
          label: 'Kind',
          options: {
            raised: 'Raised (with a shadow)',
            outlined: 'Outlined',
            tinted: 'Tinted',
            plain: 'Plain',
          },
        },
      },
    },
  },
});
