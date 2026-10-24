import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/** What someone said: a review of a client, a thought of a teacher, a line from a book. */
export default defineBlock({
  type: 'quote',
  category: 'content',
  props: z.object({
    text: z.string().min(1).max(800).describe('text'),
    author: z.string().max(80).describe('author'),
    role: z.string().max(120).optional().describe('role'),
    photo: z.string().max(2048).optional().describe('photo').meta({ control: 'image' }),
  }),
  defaults: { text: 'Най-хубавият хляб в града – всяка сутрин.', author: 'Мария Иванова' },
  allowedChildren: [],
  styles: ['color', 'textAlign', 'fontSize', 'hidden'],
  render: (block, ctx) => {
    const { text, author, role } = block.props;
    const photo = block.props.photo?.trim() ? ctx.url(block.props.photo.trim()) : null;
    // The photo shows who said it; the name beside it says the same, so it is decoration.
    const picture = photo
      ? `<img class="t-quote__photo" src="${ctx.esc(photo)}" alt="" loading="lazy" decoding="async" width="56" height="56">`
      : '';
    const who = author.trim()
      ? `<figcaption class="t-quote__who">${picture}<span><span class="t-quote__author">${ctx.esc(author.trim())}</span>` +
        (role?.trim() ? `<span class="t-quote__role">${ctx.esc(role.trim())}</span>` : '') +
        '</span></figcaption>'
      : '';
    const paragraphs = text
      .split(/\n{2,}/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => `<p>${ctx.esc(part)}</p>`)
      .join('');
    return `<figure class="${ctx.cls(block)}"${ctx.attrs(block)}><blockquote class="t-quote__text">${paragraphs}</blockquote>${who}</figure>`;
  },
  css: [
    ':where(.t-quote) { margin: 0; }',
    ':where(.t-quote__text) { position: relative; margin: 0 0 var(--space-4); font-family: var(--font-heading); font-size: var(--text-xl); line-height: 1.4; }',
    ':where(.t-quote__text)::before { content: "“"; display: block; height: 0.6em; font-size: 3em; line-height: 1; color: var(--color-primary); }',
    ':where(.t-quote__text p:last-child) { margin-bottom: 0; }',
    ':where(.t-quote__who) { display: flex; align-items: center; gap: var(--space-3); }',
    ':where(.t-quote__photo) { flex: none; width: 3.5rem; height: 3.5rem; object-fit: cover; border-radius: 50%; }',
    ':where(.t-quote__who > span) { display: grid; text-align: start; }',
    ':where(.t-quote__author) { font-weight: 700; }',
    ':where(.t-quote__role) { font-size: var(--text-sm); opacity: 0.85; }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-quote__text)::before { color: inherit; }',
  ].join('\n'),
  a11y: [
    {
      id: 'quote-author',
      check: (block) => (block.props.author.trim() ? null : { severity: 'warning' }),
    },
  ],
  sketch: [],
  docs: {
    purpose:
      'Words of a person with their name, role and photo: a review, a testimonial, a citation.',
    whenToUse:
      'For what clients or students say; two or three in columns build trust. Always name who said it.',
    example: { text: 'Децата чакат часа с нетърпение.', author: 'Г-жа Петрова', role: 'родител' },
  },
  labels: {
    bg: {
      name: 'Цитат',
      description: 'Думите на човек с името му – отзив на клиент или мисъл.',
      props: {
        text: { label: 'Думите', help: 'Празен ред започва нов абзац.' },
        author: { label: 'Кой го казва' },
        role: { label: 'Кой е той', help: 'Например „клиент от 2019 г.“ или „учител по история“.' },
        photo: {
          label: 'Снимка на човека',
          help: 'Например /media/maria.jpg. Името до нея казва кой е.',
        },
      },
    },
    en: {
      name: 'Quote',
      description: 'Words of a person with their name – a review of a client or a thought.',
      props: {
        text: { label: 'The words', help: 'An empty line starts a new paragraph.' },
        author: { label: 'Who says it' },
        role: {
          label: 'Who they are',
          help: 'For example “client since 2019” or “history teacher”.',
        },
        photo: {
          label: 'Photo of the person',
          help: 'For example /media/maria.jpg. The name beside it says who it is.',
        },
      },
    },
  },
});
