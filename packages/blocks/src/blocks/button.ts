import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';
import { safeUrl } from '../html.js';

/** Link texts that say nothing about where the link leads (WCAG 2.4.4). */
const vagueTexts = new Set([
  'тук',
  'натиснете тук',
  'кликнете тук',
  'още',
  'виж',
  'вижте',
  'линк',
  'click here',
  'here',
  'more',
  'read more',
  'link',
]);

export default defineBlock({
  type: 'button',
  category: 'content',
  props: z.object({
    label: z.string().min(1).max(60).describe('label'),
    href: z.string().max(2048).describe('href').meta({ control: 'url' }),
    newTab: z.boolean().describe('newTab'),
    storefront: z.boolean().optional().describe('storefront').meta({ group: 'advanced' }),
    variant: z.enum(['primary', 'secondary']).describe('variant'),
  }),
  defaults: { label: 'Научете повече', href: '#', newTab: false, variant: 'primary' },
  allowedChildren: [],
  styles: ['fontSize', 'hidden'],
  render: (block, ctx) => {
    const { label, newTab, variant } = block.props;
    const href = ctx.url(block.props.href);
    const cls = ctx.cls(block, `t-button--${variant}`);
    // Without a working address it is not a link; plain text keeps it out of the Tab order.
    if (!href) return `<span class="${cls}"${ctx.attrs(block)}>${ctx.esc(label)}</span>`;

    const target = newTab ? ' target="_blank" rel="noopener noreferrer"' : '';
    const hint = newTab
      ? `<span class="visually-hidden"> ${ctx.esc(ctx.strings.opensInNewTab)}</span>`
      : '';
    // A phone number must not break across two lines.
    const text = href.startsWith('tel:') ? ctx.esc(label).replace(/ /g, '&nbsp;') : ctx.esc(label);
    return `<a class="${cls}" href="${ctx.esc(href)}"${target}${ctx.attrs(block)}>${text}${hint}</a>`;
  },
  css: [
    ':where(.t-button) { display: inline-flex; align-items: center; justify-content: center; min-height: 2.75rem; padding: var(--space-2) var(--space-6); border: 2px solid var(--color-primary); border-radius: var(--radius-md); font-weight: 700; text-decoration: none; }',
    ':where(.t-button--primary) { color: var(--color-background); background: var(--color-primary); }',
    ':where(.t-button--secondary) { color: var(--color-primary); background: transparent; }',
    // Buttons one after the other stand in a row with room between them, and wrap on phones.
    ':where(.t-button + .t-button) { margin-inline-start: var(--space-3); }',
    ':where(.t-button) { margin-block: var(--space-1); }',
  ].join('\n'),
  a11y: [
    {
      id: 'link-href',
      check: (block) => {
        const href = safeUrl(block.props.href);
        return href && href !== '#' ? null : { severity: 'error' };
      },
    },
    {
      id: 'link-text',
      check: (block) => {
        const text = block.props.label.trim().toLowerCase();
        return vagueTexts.has(text)
          ? { severity: 'warning', params: { text: block.props.label.trim() } }
          : null;
      },
    },
  ],
  sketch: [{ shape: 'rectangle', aspect: 'wide', size: 'small', score: 0.7 }],
  docs: {
    purpose: 'A link that looks like a button: to another page, an email, a phone or a section.',
    whenToUse:
      'For the main actions of a page. The label says where it leads, e.g. "Свържи се с мен".',
    example: { label: 'Свържи се с мен', href: '#kontakt', newTab: false, variant: 'primary' },
  },
  labels: {
    bg: {
      name: 'Бутон',
      description: 'Бутон, който води към страница, имейл, телефон или секция.',
      props: {
        label: {
          label: 'Текст на бутона',
          help: 'Кажете къде води, например „Свържи се с мен“.',
        },
        href: {
          label: 'Адрес',
          help: 'Страница (https://…), имейл (mailto:…), телефон (tel:…) или секция (#kontakt).',
        },
        newTab: { label: 'Отваряне в нов раздел' },
        storefront: { label: 'Води към магазина след публикуване' },
        variant: {
          label: 'Вид',
          options: { primary: 'Основен (запълнен)', secondary: 'Второстепенен (с рамка)' },
        },
      },
    },
    en: {
      name: 'Button',
      description: 'A button that leads to a page, an email, a phone number or a section.',
      props: {
        label: { label: 'Button text', help: 'Say where it leads, e.g. “Contact me”.' },
        href: {
          label: 'Address',
          help: 'A page (https://…), an email (mailto:…), a phone (tel:…) or a section (#contact).',
        },
        newTab: { label: 'Open in a new tab' },
        storefront: { label: 'Link to the store on publish' },
        variant: {
          label: 'Style',
          options: { primary: 'Main (filled)', secondary: 'Secondary (outlined)' },
        },
      },
    },
  },
});
