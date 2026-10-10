import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export default defineBlock({
  type: 'heading',
  category: 'content',
  props: z.object({
    text: z.string().min(1).max(200).describe('text'),
    level: z.number().int().min(1).max(6).describe('level'),
  }),
  defaults: { text: 'Заглавие', level: 2 },
  allowedChildren: [],
  styles: ['color', 'fontFamily', 'fontSize', 'fontWeight', 'textAlign', 'hidden'],
  render: (block, ctx) =>
    `<h${block.props.level} class="${ctx.cls(block)}"${ctx.attrs(block)}>${ctx.esc(block.props.text)}</h${block.props.level}>`,
  headingLevel: (props) => props.level,
  css: [
    ':where(h1.t-heading) { font-size: var(--text-3xl); }',
    ':where(h2.t-heading) { font-size: var(--text-2xl); }',
    ':where(h3.t-heading) { font-size: var(--text-xl); }',
    ':where(h4.t-heading, h5.t-heading, h6.t-heading) { font-size: var(--text-lg); }',
  ].join('\n'),
  a11y: [
    {
      // Screen reader users jump between headings; a skipped level looks like missing content.
      id: 'heading-order',
      check: (block, { previousHeadingLevel }) => {
        const expected = previousHeadingLevel === null ? 1 : previousHeadingLevel + 1;
        return block.props.level > expected
          ? { severity: 'warning', params: { expected, actual: block.props.level } }
          : null;
      },
    },
  ],
  sketch: [
    { shape: 'thick-line', score: 0.8 },
    { shape: 'underline', score: 0.7 },
  ],
  docs: {
    purpose: 'A title for a page or a section.',
    whenToUse:
      'Level 1 once per page for its main title, level 2 for sections, level 3 inside them. Never skip a level.',
    example: { text: 'Моята история', level: 1 },
  },
  labels: {
    bg: {
      name: 'Заглавие',
      description: 'Заглавие на страницата или на секция.',
      props: {
        text: { label: 'Текст' },
        level: {
          label: 'Ниво',
          help: 'Ниво 1 е главното заглавие на страницата. Секциите са ниво 2.',
        },
      },
    },
    en: {
      name: 'Heading',
      description: 'A title for the page or for a section.',
      props: {
        text: { label: 'Text' },
        level: {
          label: 'Level',
          help: 'Level 1 is the main title of the page. Sections use level 2.',
        },
      },
    },
  },
});
