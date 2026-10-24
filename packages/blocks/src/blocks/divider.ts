import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/** A wave drawn once, used as a mask: it takes the colour of the text around it. */
const wave =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 12'%3E%3Cpath d='M0 6 Q10 0 20 6 T40 6' fill='none' stroke='black' stroke-width='2.5'/%3E%3C/svg%3E\")";

/** A line between two parts: plain, dotted, a short accent or a wave. */
export default defineBlock({
  type: 'divider',
  category: 'content',
  props: z.object({
    look: z.enum(['line', 'dots', 'short', 'wave']).describe('look'),
  }),
  defaults: { look: 'short' },
  allowedChildren: [],
  styles: ['color', 'hidden'],
  render: (block, ctx) =>
    `<hr class="${ctx.cls(block, `t-divider--${block.props.look}`)}"${ctx.attrs(block)}>`,
  css: [
    ':where(.t-divider) { height: 0; margin: var(--space-6) auto; border: 0; border-top: 2px solid color-mix(in srgb, currentColor 25%, transparent); }',
    ':where(.t-divider--dots) { border-top: 4px dotted color-mix(in srgb, currentColor 40%, transparent); width: 8rem; }',
    ':where(.t-divider--short) { width: 4rem; margin-inline: 0; border-top: 4px solid var(--color-primary); border-radius: 2px; }',
    ':where(.t-divider--wave) { height: 12px; width: 10rem; border: 0; background: currentColor; opacity: 0.45; -webkit-mask: ' +
      wave +
      ' 0 0 / 40px 12px repeat-x; mask: ' +
      wave +
      ' 0 0 / 40px 12px repeat-x; }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-divider--short) { border-top-color: currentColor; }',
  ].join('\n'),
  a11y: [],
  sketch: [],
  docs: {
    purpose: 'A line between two parts of a section.',
    whenToUse:
      'Under a heading as a short accent, or between two groups of content. Screen readers say there is a separator.',
    example: { look: 'short' },
  },
  labels: {
    bg: {
      name: 'Разделител',
      description: 'Линия между две части – обикновена, на точки, къса или вълна.',
      props: {
        look: {
          label: 'Вид',
          options: { line: 'Линия', dots: 'Точки', short: 'Къса цветна черта', wave: 'Вълна' },
        },
      },
    },
    en: {
      name: 'Divider',
      description: 'A line between two parts – plain, dotted, short or a wave.',
      props: {
        look: {
          label: 'Look',
          options: { line: 'Line', dots: 'Dots', short: 'Short coloured bar', wave: 'Wave' },
        },
      },
    },
  },
});
