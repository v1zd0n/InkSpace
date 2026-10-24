import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export interface FaqItem {
  question: string;
  answer: string;
}

/** Questions and answers, one per line as "question | answer". */
export function parseFaq(text: string): FaqItem[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bar = line.indexOf('|');
      return bar === -1
        ? { question: line, answer: '' }
        : { question: line.slice(0, bar).trim(), answer: line.slice(bar + 1).trim() };
    })
    .filter((item) => item.question);
}

/**
 * Questions people ask, each opening its answer: native <details>, so it works with the
 * keyboard and screen readers and without scripts.
 */
export default defineBlock({
  type: 'faq',
  category: 'content',
  props: z.object({
    items: z.string().max(8000).describe('items').meta({ control: 'textarea' }),
  }),
  defaults: {
    items:
      'Как да поръчам? | Обадете се или ни пишете – отговаряме в рамките на деня.\nДоставяте ли? | Да, в целия град.',
  },
  allowedChildren: [],
  styles: ['hidden'],
  render: (block, ctx) => {
    const items = parseFaq(block.props.items)
      .map(
        ({ question, answer }) =>
          `<details class="t-faq__item"><summary>${ctx.esc(question)}</summary>` +
          (answer ? `<p>${ctx.esc(answer)}</p>` : '') +
          '</details>',
      )
      .join('');
    if (!items) {
      return ctx.mode === 'publish'
        ? ''
        : `<div class="${ctx.cls(block)}"${ctx.attrs(block)}></div>`;
    }
    return `<div class="${ctx.cls(block)}"${ctx.attrs(block)}>${items}</div>`;
  },
  css: [
    ':where(.t-faq) { display: grid; gap: var(--space-3); margin-bottom: var(--space-4); }',
    ':where(.t-faq__item) { padding: var(--space-4) var(--space-5); background: color-mix(in srgb, var(--color-text) 5%, var(--color-background)); border-radius: var(--radius-md); }',
    ':where(.t-faq__item summary) { display: flex; justify-content: space-between; gap: var(--space-4); font-weight: 700; cursor: pointer; list-style: none; }',
    ':where(.t-faq__item summary)::-webkit-details-marker { display: none; }',
    ':where(.t-faq__item summary)::after { content: "+"; flex: none; font-size: 1.4em; line-height: 1; color: var(--color-primary); }',
    ':where(.t-faq__item[open] summary)::after { content: "–"; }',
    ':where(.t-faq__item p) { margin: var(--space-3) 0 0; }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-faq__item) { color: var(--color-text); }',
  ].join('\n'),
  a11y: [
    {
      id: 'faq-empty',
      check: (block) => (parseFaq(block.props.items).length ? null : { severity: 'warning' }),
    },
    {
      id: 'faq-answer',
      check: (block) => {
        const missing = parseFaq(block.props.items).filter((item) => !item.answer).length;
        return missing ? { severity: 'warning', params: { count: missing } } : null;
      },
    },
  ],
  sketch: [],
  docs: {
    purpose: 'Common questions, each opening its answer.',
    whenToUse: 'Near the end of a page, before the contact. One per line: "question | answer".',
    example: { items: 'Работите ли в неделя? | Да, от 9 до 14 ч.' },
  },
  labels: {
    bg: {
      name: 'Въпроси и отговори',
      description: 'Често задавани въпроси, всеки отваря отговора си.',
      props: {
        items: {
          label: 'Въпроси',
          help: 'По един на ред: въпрос | отговор, например „Работите ли в неделя? | Да, до 14 ч.“',
        },
      },
    },
    en: {
      name: 'Questions and answers',
      description: 'Common questions, each opening its answer.',
      props: {
        items: {
          label: 'Questions',
          help: 'One per line: question | answer, for example “Are you open on Sunday? | Yes, until 2 pm.”',
        },
      },
    },
  },
});
