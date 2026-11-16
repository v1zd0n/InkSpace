import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';
import { illustrationIds, illustrationSvg } from '../illustrations.js';

/**
 * How a picture comes to life: not at all, drawn in when the page opens, or drawn in while it is
 * scrolled into view. Either way it ends still within five seconds or with the scrolling
 * (WCAG 2.2.2), and never moves for people who asked for less motion, or on paper.
 */
export const illustrationMotions = ['none', 'appear', 'scroll'] as const;

const strokes = ':where(.t-art__line, .t-art__thin, .t-art__mark)';
const patches = ':where(.t-art__fill, .t-art__accent, .t-art__soft, .t-art__dash)';
const moves = ['rise', 'twinkle', 'float', 'sway', 'pulse'] as const;
/** A small part plays twice after the picture is drawn: all over in under five seconds. */
const moveTimes: Record<(typeof moves)[number], string> = {
  rise: '1.3s ease-in-out 1.4s 2',
  twinkle: '1.1s ease-in-out 1.3s 2',
  float: '1.6s ease-in-out 1.2s 2',
  sway: '1.2s ease-in-out 1.3s 2',
  pulse: '1s ease-in-out 1.4s 2',
};

const motionCss = [
  '@keyframes t-art-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }',
  '@keyframes t-art-show { from { opacity: 0; } to { opacity: 1; } }',
  '@keyframes t-art-rise { 0%, 100% { opacity: 1; translate: 0 0; } 50% { opacity: 0.35; translate: 0 -10px; } }',
  '@keyframes t-art-twinkle { 0%, 100% { scale: 1; } 50% { scale: 0.55; } }',
  '@keyframes t-art-float { 0%, 100% { translate: 0 0; } 50% { translate: 0 -8px; } }',
  '@keyframes t-art-sway { 0%, 100% { rotate: 0deg; } 25% { rotate: -5deg; } 75% { rotate: 5deg; } }',
  '@keyframes t-art-pulse { 0%, 100% { scale: 1; } 50% { scale: 1.08; } }',
  `:where(.t-illustration--appear, .t-illustration--scroll) ${strokes} { stroke-dasharray: 1; }`,
  `:where(.t-illustration--appear) ${strokes} { animation: t-art-draw 1.1s ease-out both; animation-delay: min(calc(var(--d, 0) * 70ms), 1.3s); }`,
  `:where(.t-illustration--appear) ${patches} { animation: t-art-show 0.8s ease-out 0.5s both; }`,
  ...moves.map(
    (move) =>
      `:where(.t-illustration--appear) :where(.t-art__move--${move}) { animation: t-art-${move} ${moveTimes[move]}; }`,
  ),
  // While scrolling, the picture is drawn as it comes up the screen: the scroll is the clock.
  '@supports (animation-timeline: view()) {',
  ':where(.t-illustration--scroll) { view-timeline: --t-art block; }',
  `:where(.t-illustration--scroll) ${strokes} { animation: t-art-draw linear both; animation-timeline: --t-art; animation-range: entry 25% cover 50%; }`,
  `:where(.t-illustration--scroll) ${patches} { animation: t-art-show linear both; animation-timeline: --t-art; animation-range: entry 60% cover 50%; }`,
  ...moves.map(
    (move) =>
      `:where(.t-illustration--scroll) :where(.t-art__move--${move}) { animation: t-art-${move} linear 2 both; animation-timeline: --t-art; animation-range: cover 40% cover 100%; }`,
  ),
  '}',
].join('\n');

/**
 * A hand-drawn picture from a fixed set (`illustrations.ts`), in the colours of the theme: lines
 * in the colour of the text, patches of the main, accent and second colour. It may draw itself
 * in. Most pictures are decoration; one that carries meaning gets a description.
 */
export default defineBlock({
  type: 'illustration',
  category: 'content',
  props: z.object({
    art: z.enum(illustrationIds).describe('art'),
    motion: z.enum(illustrationMotions).describe('motion'),
    decorative: z.boolean().describe('decorative'),
    alt: z.string().max(250).describe('alt'),
  }),
  defaults: { art: 'sparkles', motion: 'scroll', decorative: true, alt: '' },
  allowedChildren: [],
  styles: ['color', 'maxWidth', 'hidden'],
  render: (block, ctx) => {
    const { art, decorative } = block.props;
    const alt = block.props.alt.trim();
    // Nothing moves while the page is edited.
    const motion = ctx.mode === 'editor' ? 'none' : block.props.motion;
    const classes = motion === 'none' ? [] : [`t-illustration--${motion}`];
    const label = !decorative && alt ? ctx.esc(alt) : undefined;
    return `<div class="${ctx.cls(block, ...classes)}"${ctx.attrs(block)}>${illustrationSvg(art, label)}</div>`;
  },
  css: [
    // A width, not a max-width: inside a section the section's own max-width would win.
    ':where(.t-illustration) { width: min(100%, 26rem); margin: 0 auto var(--space-4); }',
    ':where(.t-illustration > .t-art) { display: block; width: 100%; height: auto; overflow: visible; }',
    `${strokes}, :where(.t-art__dash) { fill: none; stroke: currentColor; stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }`,
    ':where(.t-art__thin) { stroke-width: 2; }',
    ':where(.t-art__mark) { stroke: var(--color-accent); stroke-width: 3.5; }',
    ':where(.t-art__dash) { stroke-width: 2.5; stroke-dasharray: 3 4; }',
    ':where(.t-art__paper) { fill: var(--color-background); }',
    ':where(.t-art__fill) { fill: color-mix(in srgb, var(--color-primary) 32%, transparent); }',
    ':where(.t-art__accent) { fill: color-mix(in srgb, var(--color-accent) 55%, transparent); }',
    ':where(.t-art__soft) { fill: color-mix(in srgb, var(--color-secondary) 24%, transparent); }',
    // On a band of the main colour, its own colour would not show: the light of the text instead.
    ':where(.t-section--brand) :where(.t-art__fill) { fill: color-mix(in srgb, currentColor 24%, transparent); }',
    ':where(.t-section--brand) :where(.t-art__accent) { fill: color-mix(in srgb, var(--color-accent) 60%, var(--color-background)); }',
    ':where(.t-section--brand) :where(.t-art__soft) { fill: color-mix(in srgb, currentColor 16%, transparent); }',
    ':where(.t-section--brand, .t-section--dark) :where(.t-art__mark) { stroke: currentColor; }',
    // On a dark band the light lines need stronger patches beside them.
    ':where(.t-section--dark) :where(.t-art__fill) { fill: color-mix(in srgb, var(--color-primary) 75%, transparent); }',
    ':where(.t-section--dark) :where(.t-art__accent) { fill: color-mix(in srgb, var(--color-accent) 80%, transparent); }',
    ':where(.t-section--dark) :where(.t-art__soft) { fill: color-mix(in srgb, var(--color-secondary) 55%, transparent); }',
    ':where(.t-art__move) { transform-box: fill-box; transform-origin: center; }',
    ':where(.t-art__move--sway) { transform-origin: 50% 100%; }',
    `@media screen and (prefers-reduced-motion: no-preference) {\n${motionCss}\n}`,
  ].join('\n'),
  a11y: [
    {
      id: 'illustration-alt',
      check: (block) =>
        block.props.decorative || block.props.alt.trim() ? null : { severity: 'error' },
    },
  ],
  sketch: [],
  docs: {
    purpose: 'A hand-drawn picture in the colours of the theme, which may draw itself in.',
    whenToUse:
      'A touch of life beside a title or in an empty column: one or two per page. Leave it as decoration unless the picture itself says something; then describe it in alt. "appear" for the top of the page, "scroll" further down.',
    example: { art: 'coffee', motion: 'scroll', decorative: true, alt: '' },
  },
  labels: {
    bg: {
      name: 'Илюстрация',
      description:
        'Ръчно нарисувана картинка в цветовете на темата, която може да се нарисува сама.',
      props: {
        art: {
          label: 'Картинка',
          options: {
            notebook: 'Тетрадка с писалка',
            coffee: 'Чаша с пара',
            'paper-plane': 'Хартиено самолетче',
            easel: 'Статив с картина',
            camera: 'Фотоапарат',
            shop: 'Магазинче',
            plant: 'Растение в саксия',
            people: 'Хора заедно',
            calendar: 'Календар',
            balloons: 'Балони и конфети',
            microphone: 'Микрофон',
            envelope: 'Плик с писмо',
            arrow: 'Извита стрелка',
            sparkles: 'Искрици',
          },
        },
        motion: {
          label: 'Движение',
          help: 'Илюстрацията се нарисува сама и спира до няколко секунди. Не се движи за хората, които са поискали по-малко движение.',
          options: {
            none: 'Без движение',
            appear: 'Нарисува се при отваряне',
            scroll: 'Нарисува се при превъртане',
          },
        },
        decorative: {
          label: 'Само за украса',
          help: 'Включено: екранните четци я пропускат. Изключете, ако илюстрацията казва нещо важно.',
        },
        alt: {
          label: 'Описание на илюстрацията',
          help: 'Какво показва илюстрацията — нужно е, ако не е само за украса.',
        },
      },
    },
    en: {
      name: 'Illustration',
      description: 'A hand-drawn picture in the colours of the theme that can draw itself in.',
      props: {
        art: {
          label: 'Picture',
          options: {
            notebook: 'Notebook and pen',
            coffee: 'Steaming cup',
            'paper-plane': 'Paper plane',
            easel: 'Easel with a painting',
            camera: 'Camera',
            shop: 'Little shop',
            plant: 'Potted plant',
            people: 'People together',
            calendar: 'Calendar',
            balloons: 'Balloons and confetti',
            microphone: 'Microphone',
            envelope: 'Envelope with a letter',
            arrow: 'Curly arrow',
            sparkles: 'Sparkles',
          },
        },
        motion: {
          label: 'Motion',
          help: 'The illustration draws itself and stops within a few seconds. It stays still for people who asked for less motion.',
          options: {
            none: 'No motion',
            appear: 'Draws itself when the page opens',
            scroll: 'Draws itself while scrolling',
          },
        },
        decorative: {
          label: 'Decoration only',
          help: 'On: screen readers skip it. Turn it off if the illustration says something important.',
        },
        alt: {
          label: 'Description of the illustration',
          help: 'What the illustration shows — needed unless it is decoration only.',
        },
      },
    },
  },
});
