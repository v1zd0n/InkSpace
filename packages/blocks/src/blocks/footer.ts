import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export default defineBlock({
  type: 'footer',
  category: 'structure',
  props: z.object({
    text: z.string().max(500).optional().describe('text'),
  }),
  defaults: {},
  allowedChildren: ['@content', 'columns', 'spacer'],
  styles: ['backgroundColor', 'color', 'textAlign', 'paddingBlock', 'hidden'],
  render: (block, ctx) => {
    const text = block.props.text?.trim();
    const line = text ? `<p class="t-footer__text">${ctx.esc(text)}</p>` : '';
    return `<footer class="${ctx.cls(block)}"${ctx.attrs(block)}>${ctx.children(block)}${line}</footer>`;
  },
  css: [
    ':where(.t-footer) { padding: var(--space-8) var(--space-4); border-top: 1px solid currentColor; }',
    ':where(.t-footer > *) { max-width: 70rem; margin-inline: auto; }',
    ':where(.t-footer__text) { margin-bottom: 0; font-size: var(--text-sm); }',
  ].join('\n'),
  a11y: [],
  sketch: [
    { shape: 'rectangle', position: 'bottom', fullWidth: true, contains: 'line', score: 0.8 },
  ],
  docs: {
    purpose: 'The bottom of the page: contact details, links, copyright.',
    whenToUse: 'Once per page, as its last block.',
    example: { text: '© 2026 Мария Петрова' },
  },
  labels: {
    bg: {
      name: 'Долна част',
      description: 'Най-долната част на страницата: контакти, връзки, авторски права.',
      props: { text: { label: 'Текст най-долу', help: 'Например „© 2026 Мария Петрова“.' } },
    },
    en: {
      name: 'Footer',
      description: 'The bottom of the page: contact details, links, copyright.',
      props: { text: { label: 'Bottom line', help: 'For example “© 2026 Maria Petrova”.' } },
    },
  },
});
