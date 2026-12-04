import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/** How a cut-out stands: upright, peeking over the edge of what is under it, or a little tilted. */
export const stickerPoses = ['stand', 'peek', 'tilt'] as const;
export const stickerSizes = ['s', 'm', 'l'] as const;
export const stickerAligns = ['left', 'center', 'right'] as const;
/** How it comes in: not at all, a small pop when it is scrolled to, or floating with the scroll. */
export const stickerMotions = ['none', 'pop', 'float'] as const;

/**
 * A cut-out character or object of the site's world (a picture with a transparent background):
 * the mascot peeking over a card, a basket beside the opening hours, a ticket by the programme.
 * It is decoration unless it is described.
 */
export default defineBlock({
  type: 'sticker',
  category: 'content',
  props: z.object({
    src: z.string().max(2048).describe('src').meta({ control: 'image' }),
    alt: z.string().max(250).describe('alt'),
    decorative: z.boolean().describe('decorative'),
    pose: z.enum(stickerPoses).optional().describe('pose'),
    size: z.enum(stickerSizes).optional().describe('size'),
    align: z.enum(stickerAligns).optional().describe('align'),
    motion: z.enum(stickerMotions).optional().describe('motion'),
  }),
  defaults: { src: '', alt: '', decorative: true, pose: 'stand', size: 'm', align: 'center' },
  allowedChildren: [],
  styles: ['hidden'],
  render: (block, ctx) => {
    const src = ctx.url(block.props.src);
    if (!src) {
      return ctx.mode === 'publish'
        ? ''
        : `<div class="${ctx.cls(block, 't-sticker--empty')}"${ctx.attrs(block)}>${ctx.esc(ctx.strings.imagePlaceholder)}</div>`;
    }
    const pose = block.props.pose ?? 'stand';
    const motion = ctx.mode === 'editor' ? 'none' : (block.props.motion ?? 'none');
    const classes = [
      `t-sticker--${pose}`,
      `t-sticker--${block.props.size ?? 'm'}`,
      `t-sticker--${block.props.align ?? 'center'}`,
      motion !== 'none' ? `t-sticker--${motion}` : '',
    ].filter(Boolean);
    const alt = block.props.decorative ? '' : ctx.esc(block.props.alt);
    return `<div class="${ctx.cls(block, ...classes)}"${ctx.attrs(block)}><img src="${ctx.esc(src)}" alt="${alt}" loading="lazy" decoding="async"></div>`;
  },
  css: [
    ':where(.t-sticker) { display: flex; margin-block: var(--space-2); pointer-events: none; }',
    ':where(.t-sticker img) { width: var(--sticker-size, 12rem); max-width: 100%; height: auto; filter: drop-shadow(0 10px 14px rgb(0 0 0 / 22%)); }',
    ':where(.t-sticker--s) { --sticker-size: 7rem; }',
    ':where(.t-sticker--m) { --sticker-size: 12rem; }',
    ':where(.t-sticker--l) { --sticker-size: 18rem; }',
    ':where(.t-sticker--left) { justify-content: flex-start; }',
    ':where(.t-sticker--center) { justify-content: center; }',
    ':where(.t-sticker--right) { justify-content: flex-end; }',
    ':where(.t-sticker--tilt img) { rotate: -6deg; }',
    ':where(.t-sticker--tilt.t-sticker--right img) { rotate: 6deg; }',
    // Peeking: it sits on the top edge of what comes after it, half hidden behind it.
    ':where(.t-sticker--peek) { position: relative; z-index: 0; margin-bottom: calc(var(--sticker-size, 12rem) * -0.42); }',
    ':where(.t-sticker--peek + *) { position: relative; z-index: 1; }',
    // A card fills its column; under a peeking sticker it keeps to its words instead, or it
    // would stretch by the sticker's height and run out of the column.
    ':where(.t-sticker--peek + .t-card) { height: auto; }',
    ':where(.t-sticker--empty) { display: grid; place-items: center; width: min(100%, 11rem); min-height: 8rem; margin-inline: auto; padding: var(--space-3); border: 2px dashed currentColor; border-radius: 50%; text-align: center; }',
    '@media screen and (prefers-reduced-motion: no-preference) { @supports (animation-timeline: view()) {',
    '@keyframes t-sticker-pop { from { opacity: 0; scale: 0.6; translate: 0 1.5rem; } 70% { opacity: 1; scale: 1.06; } to { scale: 1; translate: 0 0; } }',
    '@keyframes t-sticker-float { from { translate: 0 2.5rem; } to { translate: 0 -2.5rem; } }',
    ':where(.t-sticker--pop img) { animation: t-sticker-pop linear both; animation-timeline: view(); animation-range: entry 10% entry 90%; }',
    ':where(.t-sticker--float img) { animation: t-sticker-float linear both; animation-timeline: view(); }',
    '} }',
  ].join('\n'),
  a11y: [
    {
      id: 'sticker-alt',
      check: (block) =>
        block.props.decorative || block.props.alt.trim() ? null : { severity: 'error' },
    },
  ],
  sketch: [],
  docs: {
    purpose:
      'A cut-out character or object of the site’s world (a picture with a transparent background): the mascot peeking over a card, a prop beside a text.',
    whenToUse:
      'One or two per page, to carry the world of the opening scene down the page: the same character in another pose, or an object of its world. Mark it decorative unless it shows something the words do not say. Put a peeking sticker right before the card or band it peeks over.',
    example: {
      src: '/media/buhal.webp',
      decorative: true,
      pose: 'peek',
      size: 'm',
      align: 'right',
    },
  },
  labels: {
    bg: {
      name: 'Стикер',
      description:
        'Изрязан герой или предмет от света на сайта, например талисманът, който наднича.',
      props: {
        src: { label: 'Картина', help: 'С прозрачен фон. Например /media/buhal.webp.' },
        alt: { label: 'Описание', help: 'Само ако стикерът показва нещо, което думите не казват.' },
        decorative: {
          label: 'Само украса',
          help: 'Екранните четци го прескачат. Така е за повечето стикери.',
        },
        pose: {
          label: 'Как стои',
          options: { stand: 'Изправен', peek: 'Наднича над следващото', tilt: 'Наклонен' },
        },
        size: { label: 'Размер', options: { s: 'Малък', m: 'Среден', l: 'Голям' } },
        align: { label: 'Място', options: { left: 'Вляво', center: 'В средата', right: 'Вдясно' } },
        motion: {
          label: 'Движение при превъртане',
          help: 'Не се движи за хората, които са поискали по-малко движение.',
          options: { none: 'Без', pop: 'Изскача', float: 'Плава' },
        },
      },
    },
    en: {
      name: 'Sticker',
      description:
        'A cut-out character or object of the site’s world, such as the mascot peeking in.',
      props: {
        src: {
          label: 'Picture',
          help: 'With a transparent background. For example /media/owl.webp.',
        },
        alt: {
          label: 'Description',
          help: 'Only when the sticker shows something the words do not say.',
        },
        decorative: {
          label: 'Decoration only',
          help: 'Screen readers skip it. That is right for most stickers.',
        },
        pose: {
          label: 'How it stands',
          options: { stand: 'Upright', peek: 'Peeks over the next part', tilt: 'Tilted' },
        },
        size: { label: 'Size', options: { s: 'Small', m: 'Medium', l: 'Large' } },
        align: {
          label: 'Place',
          options: { left: 'Left', center: 'In the middle', right: 'Right' },
        },
        motion: {
          label: 'Motion while scrolling',
          help: 'It stays still for people who asked for less motion.',
          options: { none: 'None', pop: 'Pops in', float: 'Floats' },
        },
      },
    },
  },
});
