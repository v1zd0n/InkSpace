import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export default defineBlock({
  type: 'spacer',
  category: 'layout',
  props: z.object({
    size: z.enum(['sm', 'md', 'lg', 'xl']).describe('size'),
  }),
  defaults: { size: 'md' },
  allowedChildren: [],
  styles: ['hidden'],
  // Only space: hidden from screen readers.
  render: (block, ctx) =>
    `<div class="${ctx.cls(block, `t-spacer--${block.props.size}`)}" aria-hidden="true"${ctx.attrs(block)}></div>`,
  css: [
    ':where(.t-spacer--sm) { height: var(--space-4); }',
    ':where(.t-spacer--md) { height: var(--space-8); }',
    ':where(.t-spacer--lg) { height: var(--space-10); }',
    ':where(.t-spacer--xl) { height: calc(var(--space-10) * 2); }',
  ].join('\n'),
  a11y: [],
  sketch: [],
  docs: {
    purpose: 'Empty vertical space between blocks.',
    whenToUse: 'When two blocks need more room between them than the default spacing.',
    example: { size: 'lg' },
  },
  labels: {
    bg: {
      name: 'Празно място',
      description: 'Празно място между два блока.',
      props: {
        size: {
          label: 'Размер',
          options: { sm: 'Малко', md: 'Средно', lg: 'Голямо', xl: 'Много голямо' },
        },
      },
    },
    en: {
      name: 'Spacer',
      description: 'Empty space between two blocks.',
      props: {
        size: {
          label: 'Size',
          options: { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' },
        },
      },
    },
  },
});
