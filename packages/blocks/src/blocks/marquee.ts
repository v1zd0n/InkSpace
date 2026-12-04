import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export const marqueeTones = ['brand', 'dark', 'accent', 'plain'] as const;

/** The words of a band, one per line, without empty lines. */
export function parseMarquee(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** How many times the words go round so a band fills a wide screen. */
const rounds = (count: number) => Math.max(2, Math.ceil(12 / Math.max(count, 1)));

/**
 * A band of short words across the page between two parts ("7–8 ноември • Студентски център •
 * Вход свободен"), like the ribbons of festival and hackathon sites. It slides only while the page
 * is scrolled (the scroll is the clock), never by itself; with less motion, on paper or in older
 * browsers it stands still. Screen readers read the words once, as a list; the repeated band is
 * hidden from them.
 */
export default defineBlock({
  type: 'marquee',
  category: 'content',
  props: z.object({
    text: z.string().min(1).max(400).describe('text'),
    tone: z.enum(marqueeTones).optional().describe('tone'),
    tilt: z.boolean().optional().describe('tilt'),
  }),
  defaults: { text: 'Първо\nВторо\nТрето', tone: 'brand', tilt: true },
  allowedChildren: [],
  styles: ['hidden'],
  render: (block, ctx) => {
    const words = parseMarquee(block.props.text);
    if (!words.length) return '';
    const tone = block.props.tone ?? 'brand';
    const classes = [
      `t-marquee--${tone}`,
      block.props.tilt ? 't-marquee--tilt' : '',
      ctx.mode === 'editor' ? '' : 't-motion',
    ].filter(Boolean);
    const round = words.map((word) => `<span>${ctx.esc(word)}</span>`).join('');
    const track = `<span class="t-marquee__track">${round.repeat(rounds(words.length))}</span>`;
    return (
      `<div class="${ctx.cls(block, ...classes)}"${ctx.attrs(block)}>` +
      `<ul class="visually-hidden">${words.map((word) => `<li>${ctx.esc(word)}</li>`).join('')}</ul>` +
      `<div class="t-marquee__band" aria-hidden="true">${track}${track}</div></div>`
    );
  },
  css: [
    ':where(.t-marquee) { position: relative; z-index: 2; overflow: hidden; padding-block: var(--space-3); }',
    ':where(.t-marquee--tilt) { rotate: -1.6deg; margin-block: var(--space-4); width: calc(100% + 2rem); margin-inline: -1rem; }',
    ':where(.t-marquee--brand) { color: var(--color-background); background: var(--color-primary); }',
    ':where(.t-marquee--dark) { color: var(--color-background); background: var(--color-text); }',
    ':where(.t-marquee--accent) { color: var(--color-background); background: var(--color-accent); }',
    ':where(.t-marquee--plain) { color: var(--color-text); background: var(--color-background); border-block: 2px solid currentColor; }',
    ':where(.t-marquee__band) { display: flex; width: max-content; }',
    ':where(.t-marquee__track) { display: flex; flex-shrink: 0; }',
    ':where(.t-marquee__track > span) { padding-inline: var(--space-4); font-family: var(--font-heading); font-size: var(--text-lg); font-weight: var(--font-heading-weight, 700); letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }',
    ':where(.t-marquee__track > span)::after { content: "✦"; margin-left: var(--space-8); font-size: 0.7em; vertical-align: 0.15em; }',
    '@media screen and (prefers-reduced-motion: no-preference) { @supports (animation-timeline: view()) {',
    '@keyframes t-marquee-slide { from { translate: 0 0; } to { translate: -50% 0; } }',
    ':where(.t-motion .t-marquee__band) { animation: t-marquee-slide linear both; animation-timeline: view(); }',
    '} }',
  ].join('\n'),
  a11y: [],
  sketch: [],
  docs: {
    purpose:
      'A band of short words across the page, like the ribbons of festival sites: dates, place, what is free, the three things the site is about.',
    whenToUse:
      'Between two sections, at most once or twice per page, with three to six short items (one per line). Use the main colour on a light page, dark on a coloured one. It slides only while scrolling.',
    example: {
      text: '7–8 ноември\nСтуденти от цялата страна\nВход свободен',
      tone: 'brand',
      tilt: true,
    },
  },
  labels: {
    bg: {
      name: 'Лента с текст',
      description: 'Лента с кратки думи между две части, която се плъзга при превъртане.',
      props: {
        text: {
          label: 'Думите',
          help: 'По един кратък надпис на ред, например дата, място, „Вход свободен“.',
        },
        tone: {
          label: 'Цвят',
          options: {
            brand: 'Основният цвят',
            dark: 'Тъмен',
            accent: 'Акцентът',
            plain: 'Като страницата',
          },
        },
        tilt: { label: 'Леко наклонена' },
      },
    },
    en: {
      name: 'Text band',
      description: 'A band of short words between two parts that slides while scrolling.',
      props: {
        text: {
          label: 'Words',
          help: 'One short line each, such as a date, a place, “Free entry”.',
        },
        tone: {
          label: 'Colour',
          options: {
            brand: 'The main colour',
            dark: 'Dark',
            accent: 'The accent',
            plain: 'Like the page',
          },
        },
        tilt: { label: 'Slightly tilted' },
      },
    },
  },
});
