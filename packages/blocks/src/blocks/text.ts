import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/** An empty line starts a new paragraph; a single line break stays a line break. */
function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export default defineBlock({
  type: 'text',
  category: 'content',
  props: z.object({
    text: z.string().max(5000).describe('text').meta({ control: 'textarea' }),
  }),
  defaults: { text: 'Напишете текста тук.' },
  allowedChildren: [],
  styles: ['color', 'fontSize', 'fontWeight', 'textAlign', 'hidden'],
  render: (block, ctx) => {
    const html = paragraphs(block.props.text)
      .map((paragraph) => `<p>${ctx.esc(paragraph).replace(/\n/g, '<br>')}</p>`)
      .join('');
    return `<div class="${ctx.cls(block)}"${ctx.attrs(block)}>${html}</div>`;
  },
  css: [
    ':where(.t-text p:last-child) { margin-bottom: 0; }',
    // Words leave a breath before what follows them.
    ':where(.t-text + .t-columns, .t-text + .t-stats, .t-text + .t-faq) { margin-top: var(--space-6); }',
    ':where(.t-text + .t-button, .t-text + .t-button + .t-button) { margin-top: var(--space-4); }',
  ].join('\n'),
  a11y: [
    {
      id: 'text-empty',
      check: (block) => (block.props.text.trim() ? null : { severity: 'warning' }),
    },
  ],
  sketch: [
    { shape: 'rectangle', contains: 'zigzag', score: 0.9 },
    { shape: 'zigzag', score: 0.8 },
  ],
  docs: {
    purpose: 'One or more paragraphs of text.',
    whenToUse: 'For any running text. An empty line between paragraphs starts a new one.',
    example: { text: 'Аз съм учителка по история.\n\nОбичам да пътувам из България.' },
  },
  labels: {
    bg: {
      name: 'Текст',
      description: 'Един или няколко абзаца текст.',
      props: { text: { label: 'Текст', help: 'Празен ред започва нов абзац.' } },
    },
    en: {
      name: 'Text',
      description: 'One or more paragraphs of text.',
      props: { text: { label: 'Text', help: 'An empty line starts a new paragraph.' } },
    },
  },
});
