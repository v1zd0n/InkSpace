import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export default defineBlock({
  type: 'section',
  category: 'structure',
  props: z.object({
    label: z.string().max(80).optional().describe('label'),
    anchor: z
      .string()
      .max(40)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      // "main" is the id of the page's main content.
      .refine((value) => value !== 'main')
      .optional()
      .describe('anchor')
      .meta({ group: 'advanced' }),
  }),
  defaults: {},
  allowedChildren: ['@content', 'columns', 'spacer'],
  styles: [
    'backgroundColor',
    'color',
    'textAlign',
    'paddingBlock',
    'paddingInline',
    'maxWidth',
    'hidden',
  ],
  render: (block, ctx) => {
    const { label, anchor } = block.props;
    const id = anchor ? ` id="${ctx.esc(anchor)}"` : '';
    // A named section becomes a region landmark that screen reader users can jump to.
    const name = label?.trim() ? ` aria-label="${ctx.esc(label.trim())}"` : '';
    return `<section class="${ctx.cls(block)}"${id}${name}${ctx.attrs(block)}>${ctx.children(block)}</section>`;
  },
  css: [
    ':where(.t-section) { padding: var(--space-8) var(--space-4); }',
    ':where(.t-section > *) { max-width: 70rem; margin-inline: auto; }',
  ].join('\n'),
  a11y: [],
  sketch: [{ shape: 'rectangle', size: 'large', score: 0.5 }],
  docs: {
    purpose: 'A part of the page that groups related content, such as "About me" or "Contact".',
    whenToUse: 'Start each topic of the page with a section and put a heading first inside it.',
    example: { label: 'За мен', anchor: 'za-men' },
  },
  labels: {
    bg: {
      name: 'Секция',
      description: 'Част от страницата за една тема, например „За мен“.',
      props: {
        label: {
          label: 'Име на секцията',
          help: 'Чете се от екранните четци. Например „За мен“.',
        },
        anchor: {
          label: 'Адрес на секцията',
          help: 'Например kontakt. Тогава бутон с адрес #kontakt води тук.',
        },
      },
    },
    en: {
      name: 'Section',
      description: 'A part of the page for one topic, such as “About me”.',
      props: {
        label: { label: 'Section name', help: 'Read by screen readers. For example “About me”.' },
        anchor: {
          label: 'Section address',
          help: 'For example contact. A button with the address #contact then leads here.',
        },
      },
    },
  },
});
