import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export interface Stat {
  value: string;
  label: string;
}

/** Numbers with what they count, one per line as "number | what". */
export function parseStats(text: string): Stat[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bar = line.indexOf('|');
      return bar === -1
        ? { value: line, label: '' }
        : { value: line.slice(0, bar).trim(), label: line.slice(bar + 1).trim() };
    })
    .filter((stat) => stat.value);
}

/**
 * A few big numbers that tell a story: years of work, happy clients, kilometres walked. A
 * description list: each label is the term, its number the value; the number shows first.
 */
export default defineBlock({
  type: 'stats',
  category: 'content',
  props: z.object({
    items: z.string().max(1000).describe('items').meta({ control: 'textarea' }),
  }),
  defaults: { items: '12 | години опит\n3000+ | доволни клиенти\n24/7 | на линия' },
  allowedChildren: [],
  styles: ['color', 'textAlign', 'hidden'],
  render: (block, ctx) => {
    const items = parseStats(block.props.items)
      .map(
        ({ value, label }) =>
          `<div class="t-stats__item"><dt>${ctx.esc(label || value)}</dt><dd>${ctx.esc(value)}</dd></div>`,
      )
      .join('');
    if (!items) {
      return ctx.mode === 'publish'
        ? ''
        : `<div class="${ctx.cls(block)}"${ctx.attrs(block)}></div>`;
    }
    return `<dl class="${ctx.cls(block)}"${ctx.attrs(block)}>${items}</dl>`;
  },
  css: [
    ':where(.t-stats) { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-6); margin: 0 0 var(--space-4); }',
    ':where(.t-stats__item) { display: flex; flex-direction: column-reverse; gap: var(--space-1); }',
    ':where(.t-stats__item dd) { margin: 0; font-family: var(--font-heading); font-size: clamp(2rem, 5vw, 3.25rem); font-weight: 800; line-height: 1; color: var(--color-primary); }',
    ':where(.t-stats__item dt) { font-weight: 600; }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-stats__item dd) { color: inherit; }',
  ].join('\n'),
  a11y: [
    {
      id: 'stats-label',
      check: (block) =>
        parseStats(block.props.items).some((stat) => !stat.label) ? { severity: 'warning' } : null,
    },
  ],
  sketch: [],
  docs: {
    purpose: 'A few big numbers with what they count.',
    whenToUse: 'Two to four numbers that prove a point. One per line: "number | what it counts".',
    example: { items: '25 | години в занаята\n1200 | торти' },
  },
  labels: {
    bg: {
      name: 'Числа',
      description: 'Няколко големи числа с това, което броят.',
      props: {
        items: {
          label: 'Числа',
          help: 'По едно на ред: число | какво брои, например „12 | години опит“.',
        },
      },
    },
    en: {
      name: 'Numbers',
      description: 'A few big numbers with what they count.',
      props: {
        items: {
          label: 'Numbers',
          help: 'One per line: number | what it counts, for example “12 | years of work”.',
        },
      },
    },
  },
});
