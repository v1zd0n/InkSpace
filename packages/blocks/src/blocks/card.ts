import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export const cardVariants = ['raised', 'outlined', 'tinted', 'plain'] as const;
/**
 * A card that is an object of the site's world: a ticket with notches, a photo in a white frame,
 * a sticky note, a chalkboard or a rubber stamp. Notes and photos lean a little, each its own way.
 */
export const cardLooks = ['none', 'ticket', 'polaroid', 'note', 'board', 'stamp'] as const;

/**
 * A card: a box that holds a picture, a heading, some text and a button together, for a service,
 * a product, a price or a person. Put cards in columns to set them side by side.
 */
export default defineBlock({
  type: 'card',
  category: 'content',
  props: z.object({
    variant: z.enum(cardVariants).describe('variant'),
    look: z.enum(cardLooks).optional().describe('look'),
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
  render: (block, ctx) => {
    const look = block.props.look ?? 'none';
    const classes = [`t-card--${block.props.variant}`, look !== 'none' ? `t-card--${look}` : ''];
    return `<div class="${ctx.cls(block, ...classes.filter(Boolean))}"${ctx.attrs(block)}>${ctx.children(block)}</div>`;
  },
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
    // The looks. Each keeps the page's own text and background colours, so every pair stays as
    // readable as the theme makes it.
    ':where(.t-card--ticket, .t-card--polaroid, .t-card--note, .t-card--board, .t-card--stamp) { position: relative; box-shadow: none; border: 0; }',
    ':where(.t-card--ticket) { color: var(--color-text); background: radial-gradient(circle at 0 50%, transparent 0.85rem, var(--color-background) 0.9rem) left / 51% 100% no-repeat, radial-gradient(circle at 100% 50%, transparent 0.85rem, var(--color-background) 0.9rem) right / 51% 100% no-repeat; filter: drop-shadow(0 12px 18px rgb(0 0 0 / 18%)); padding-inline: var(--space-8); }',
    ':where(.t-card--ticket)::after { content: ""; position: absolute; top: var(--space-4); bottom: var(--space-4); right: 1.9rem; border-right: 2px dashed color-mix(in srgb, var(--color-text) 28%, transparent); }',
    ':where(.t-card--polaroid) { color: var(--color-text); background: color-mix(in srgb, var(--color-background) 88%, #ffffff); padding: var(--space-3) var(--space-3) var(--space-6); border-radius: 2px; box-shadow: 0 2px 4px rgb(0 0 0 / 10%), 0 18px 34px -16px rgb(0 0 0 / 38%); }',
    ':where(.t-card--polaroid .t-image:first-child) { margin: 0 0 var(--space-3); }',
    ':where(.t-card--polaroid .t-image:first-child img) { border-radius: 0; aspect-ratio: 1; }',
    ':where(.t-card--polaroid)::before { content: ""; position: absolute; top: -0.7rem; left: 50%; width: 5.5rem; height: 1.5rem; translate: -50% 0; rotate: -3deg; background: color-mix(in srgb, var(--color-accent) 35%, rgb(255 255 255 / 60%)); opacity: 0.85; }',
    ':where(.t-card--note) { color: var(--color-text); background: color-mix(in srgb, var(--color-accent) 14%, var(--color-background)); border-radius: 2px 2px 1.4rem 2px; box-shadow: 0 16px 24px -18px rgb(0 0 0 / 45%); }',
    ':where(.t-card--board) { color: var(--color-background); background: color-mix(in srgb, var(--color-text) 88%, #1d3a2c); border: 0.55rem solid color-mix(in srgb, #8a5a2b 80%, var(--color-text)); border-radius: var(--radius-sm); box-shadow: inset 0 0 2.5rem rgb(0 0 0 / 35%), 0 18px 30px -18px rgb(0 0 0 / 55%); }',
    ':where(.t-card--board) :where(a:not(.t-button)) { color: inherit; }',
    ':where(.t-card--board) :where(.t-button--primary) { color: var(--color-text); background: var(--color-background); border-color: var(--color-background); }',
    ':where(.t-card--board) :where(.t-heading__eyebrow, .t-heading__accent--script, .t-heading__accent--elegant) { color: inherit; }',
    ':where(.t-card--stamp) { color: var(--color-text); background: var(--color-background); border: 3px solid var(--color-primary); outline: 2px dashed color-mix(in srgb, var(--color-primary) 55%, transparent); outline-offset: -0.7rem; border-radius: var(--radius-sm); }',
    ':where(.t-card--stamp) :where(h2, h3, h4) { color: var(--color-primary); text-transform: uppercase; letter-spacing: 0.06em; }',
    // Notes, photos and stamps lean a little, each its own way.
    ':where(.t-column:nth-child(odd)) :where(.t-card--note, .t-card--polaroid) { rotate: -1.6deg; }',
    ':where(.t-column:nth-child(even)) :where(.t-card--note, .t-card--polaroid) { rotate: 1.3deg; }',
    ':where(.t-card--stamp) { rotate: -1deg; }',
    '@media (prefers-reduced-motion: no-preference) { :where(.t-card--note, .t-card--polaroid, .t-card--ticket) { transition: rotate 0.25s ease, translate 0.25s ease; } :where(.t-card--note, .t-card--polaroid, .t-card--ticket):hover { rotate: 0deg; translate: 0 -0.25rem; } }',
  ].join('\n'),
  a11y: [],
  sketch: [],
  docs: {
    purpose: 'A box that keeps a picture, a heading, text and a button together.',
    whenToUse:
      'For services, products, prices, team members or articles; put two to four cards in columns. Start the card with its picture and its heading. A look makes it an object of the site’s world: tickets for a programme, framed photos for works or people, notes for news, a chalkboard for a menu or prices, a stamp for a promise.',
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
        look: {
          label: 'Предмет',
          help: 'Картата изглежда като предмет от света на сайта.',
          options: {
            none: 'Обикновена',
            ticket: 'Билет',
            polaroid: 'Снимка в рамка',
            note: 'Бележка',
            board: 'Черна дъска',
            stamp: 'Печат',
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
        look: {
          label: 'Object',
          help: 'The card looks like an object of the site’s world.',
          options: {
            none: 'Ordinary',
            ticket: 'Ticket',
            polaroid: 'Framed photo',
            note: 'Sticky note',
            board: 'Chalkboard',
            stamp: 'Stamp',
          },
        },
      },
    },
  },
});
