import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/**
 * A row of columns on a 12-column grid. Each column's width is its `span` style; on phones the
 * columns stack unless a phone span is set (see the CSS generator).
 */
export default defineBlock({
  type: 'columns',
  category: 'layout',
  props: z.object({
    categories: z
      .string()
      .max(1600)
      .optional()
      .describe('categories')
      .meta({ control: 'textarea' }),
  }),
  defaults: {},
  allowedChildren: ['column'],
  styles: ['gap', 'hidden'],
  render: (block, ctx) => {
    const names = block.props.categories?.split('\n') ?? [];
    const groups = new Map<string, number[]>();
    block.children.forEach((_, index) => {
      const name = names[index]?.trim();
      if (name) groups.set(name, [...(groups.get(name) ?? []), index]);
    });
    const filter =
      groups.size > 1
        ? `<label class="t-collection-filter" hidden>${ctx.esc(ctx.strings.filterCollection)}
      <select data-collection-filter><option value="">${ctx.esc(ctx.strings.allCollections)}</option>${[
        ...groups,
      ]
        .map(([name, indexes]) => `<option value="${indexes.join(',')}">${ctx.esc(name)}</option>`)
        .join('')}</select></label>`
        : '';
    return `<div class="${ctx.cls(block)}"${ctx.attrs(block)}>${filter}${ctx.children(block)}</div>`;
  },
  css: [
    ':where(.t-columns) { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: var(--space-6); }',
    ':where(.t-collection-filter) { grid-column: 1 / -1; display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; font-weight: 700; }',
    ':where(.t-collection-filter select) { min-height: 2.75rem; padding: var(--space-2) var(--space-3); color: var(--color-text); background: var(--color-background); font: inherit; border: 1px solid currentColor; border-radius: var(--radius-sm); }',
    ':where(.t-collection-filter[hidden], .t-column[hidden]) { display: none !important; }',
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
      props: {
        categories: {
          label: 'Категории за филтриране',
          help: 'По една категория на ред, в реда на колоните.',
        },
      },
    },
    en: {
      name: 'Columns',
      description: 'Puts blocks side by side, for example an image next to a text.',
      props: {
        categories: {
          label: 'Filter categories',
          help: 'One category per line, in the same order as the columns.',
        },
      },
    },
  },
});
