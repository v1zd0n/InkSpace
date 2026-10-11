import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/**
 * A contact form: name, email and message, each with a visible label tied to its field,
 * the right input types and autocomplete, and required fields marked in the label text too
 * (not by colour or an asterisk alone). Where the messages go is set in the Management tab;
 * the published site gets the address from the forms service (B11).
 */
export default defineBlock({
  type: 'contact-form',
  category: 'content',
  props: z.object({
    submitLabel: z.string().min(1).max(40).describe('submitLabel'),
    action: z.string().max(2048).optional().describe('action').meta({ group: 'advanced' }),
  }),
  defaults: { submitLabel: 'Изпрати' },
  allowedChildren: [],
  styles: ['maxWidth', 'hidden'],
  render: (block, ctx) => {
    const id = (field: string) => ctx.esc(`${block.id}-${field}`);
    const action = block.props.action ? ctx.url(block.props.action) : null;
    const { form } = ctx.strings;
    const field = (name: string, label: string, control: string) =>
      `<p class="t-contact-form__field"><label for="${id(name)}">${ctx.esc(label)} ` +
      `<span class="t-contact-form__required">${ctx.esc(form.required)}</span></label>${control}</p>`;
    return (
      `<form class="${ctx.cls(block)}"${ctx.attrs(block)} method="post"` +
      `${action ? ` action="${ctx.esc(action)}"` : ''}>` +
      field(
        'name',
        form.name,
        `<input id="${id('name')}" name="name" type="text" autocomplete="name" required maxlength="100">`,
      ) +
      field(
        'email',
        form.email,
        `<input id="${id('email')}" name="email" type="email" autocomplete="email" required maxlength="254">`,
      ) +
      field(
        'message',
        form.message,
        `<textarea id="${id('message')}" name="message" rows="5" required maxlength="5000"></textarea>`,
      ) +
      `<button type="submit" class="t-contact-form__submit">${ctx.esc(block.props.submitLabel)}</button>` +
      '</form>'
    );
  },
  css: [
    ':where(.t-contact-form) { display: grid; gap: var(--space-4); max-width: 36rem; }',
    ':where(.t-contact-form__field) { display: grid; gap: var(--space-1); margin: 0; }',
    ':where(.t-contact-form label) { font-weight: 600; }',
    ':where(.t-contact-form__required) { font-weight: 400; font-size: var(--text-sm); }',
    ':where(.t-contact-form input, .t-contact-form textarea) { width: 100%; padding: var(--space-2) var(--space-3); font: inherit; color: inherit; background: var(--color-background); border: 2px solid currentColor; border-radius: var(--radius-sm); }',
    ':where(.t-contact-form input:focus-visible, .t-contact-form textarea:focus-visible, .t-contact-form__submit:focus-visible) { outline: 3px solid var(--color-primary); outline-offset: 2px; }',
    ':where(.t-contact-form__submit) { justify-self: start; min-height: 2.75rem; padding: var(--space-2) var(--space-6); font: inherit; font-weight: 700; color: var(--color-background); background: var(--color-primary); border: 0; border-radius: var(--radius-sm); cursor: pointer; }',
  ].join('\n'),
  a11y: [],
  sketch: [{ shape: 'rectangle', contains: 'rectangle', score: 0.7 }],
  docs: {
    purpose: 'A form visitors use to send a message: name, email and message.',
    whenToUse:
      'On a contact page or at the end of a page. The recipient is set in the Management tab.',
    example: { submitLabel: 'Изпратете съобщение' },
  },
  labels: {
    bg: {
      name: 'Форма за контакт',
      description: 'Име, имейл и съобщение, които посетителите ви изпращат.',
      props: {
        submitLabel: { label: 'Текст на бутона' },
        action: {
          label: 'Адрес за изпращане',
          help: 'Попълва се сам при публикуване. Променяйте го само ако знаете какво правите.',
        },
      },
    },
    en: {
      name: 'Contact form',
      description: 'Name, email and message that visitors send you.',
      props: {
        submitLabel: { label: 'Button text' },
        action: {
          label: 'Send to address',
          help: 'Filled in when publishing. Change it only if you know what you are doing.',
        },
      },
    },
  },
});
