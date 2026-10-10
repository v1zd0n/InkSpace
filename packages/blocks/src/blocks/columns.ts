import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/**
 * A row of columns on a 12-column grid. Each column's width is its `span` style; on phones the
 * columns stack unless a phone span is set (see the CSS generator).
 */
export default defineBlock({
  type: 'columns',
  category: 'layout',
  props: z.object({}),
  defaults: {},
  allowedChildren: ['column'],
  styles: ['gap', 'hidden'],
  render: (block, ctx) =>
    `<div class="${ctx.cls(block)}"${ctx.attrs(block)}>${ctx.children(block)}</div>`,
  css: [
    ':where(.t-columns) { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: var(--space-6); }',
    '@media (max-width: 600px) { :where(.t-columns > .t-column) { grid-column: 1 / -1; } }',
  ].join('\n'),
  a11y: [],
  sketch: [],
  docs: {
    purpose: 'Puts blocks side by side, for example an image next to a text.',
    whenToUse: 'When two to four things belong next to each other on wide screens.',
    example: {},
  },
  labels: {
    bg: {
      name: 'Колони',
      description: 'Подрежда блокове един до друг, например снимка до текст.',
      props: {},
    },
    en: {
      name: 'Columns',
      description: 'Puts blocks side by side, for example an image next to a text.',
      props: {},
    },
  },
});
