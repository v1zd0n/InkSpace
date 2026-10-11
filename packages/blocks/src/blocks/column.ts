import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export default defineBlock({
  type: 'column',
  category: 'layout',
  props: z.object({}),
  defaults: {},
  // Half of the 12-column grid; the editor and the layout inference change it.
  defaultStyle: { base: { span: 6 } },
  allowedChildren: ['@content', 'columns', 'spacer'],
  styles: ['span', 'backgroundColor', 'padding', 'textAlign', 'hidden'],
  render: (block, ctx) =>
    `<div class="${ctx.cls(block)}"${ctx.attrs(block)}>${ctx.children(block)}</div>`,
  css: ':where(.t-column) { grid-column: 1 / -1; min-width: 0; }',
  a11y: [],
  sketch: [],
  docs: {
    purpose: 'One column inside a columns block. Its width is set in twelfths of the row.',
    whenToUse: 'Only inside columns; a column cannot go anywhere else.',
    example: {},
  },
  labels: {
    bg: { name: 'Колона', description: 'Една колона в блок „Колони“.', props: {} },
    en: { name: 'Column', description: 'One column inside a columns block.', props: {} },
  },
});
