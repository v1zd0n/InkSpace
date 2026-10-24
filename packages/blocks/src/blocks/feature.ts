import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';
import { iconIds, iconSvg } from '../icons.js';

/** A short point with an icon: what a business offers, why to choose it, a step of a process. */
export default defineBlock({
  type: 'feature',
  category: 'content',
  props: z.object({
    icon: z.enum(iconIds).describe('icon'),
    title: z.string().min(1).max(120).describe('title'),
    text: z.string().max(600).describe('text'),
    level: z.number().int().min(2).max(4).describe('level'),
    layout: z.enum(['stacked', 'beside']).describe('layout'),
  }),
  defaults: {
    icon: 'sparkles',
    title: 'Какво предлагаме',
    text: 'Едно-две изречения, които казват защо това е важно.',
    level: 3,
    layout: 'stacked',
  },
  allowedChildren: [],
  styles: ['color', 'textAlign', 'hidden'],
  render: (block, ctx) => {
    const { icon, title, text, level, layout } = block.props;
    const body = text.trim() ? `<p class="t-feature__text">${ctx.esc(text.trim())}</p>` : '';
    return (
      `<div class="${ctx.cls(block, `t-feature--${layout}`)}"${ctx.attrs(block)}>` +
      `<span class="t-feature__icon">${iconSvg(icon, 't-feature__svg')}</span>` +
      `<div class="t-feature__words"><h${level} class="t-feature__title">${ctx.esc(title)}</h${level}>${body}</div>` +
      '</div>'
    );
  },
  css: [
    // Stacked, the icon is a box in the line of text: it follows the text's alignment.
    ':where(.t-feature--stacked .t-feature__icon) { margin-bottom: var(--space-3); }',
    ':where(.t-feature--beside) { display: grid; grid-template-columns: auto 1fr; gap: var(--space-4); align-items: start; }',
    ':where(.t-feature__icon) { display: inline-grid; place-items: center; width: 3rem; height: 3rem; color: var(--color-primary); background: color-mix(in srgb, var(--color-primary) 12%, var(--color-background)); border-radius: var(--radius-md); }',
    ':where(.t-feature__svg) { width: 1.5rem; height: 1.5rem; }',
    ':where(.t-feature__title) { margin: 0 0 var(--space-1); font-size: var(--text-lg); }',
    ':where(.t-feature__text) { margin: 0; }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-feature__icon) { color: inherit; background: rgb(255 255 255 / 14%); }',
  ].join('\n'),
  headingLevel: (props) => props.level,
  a11y: [],
  sketch: [],
  docs: {
    purpose: 'A short point with an icon, a heading and a sentence.',
    whenToUse:
      'Three or four in columns say what a business offers or why to choose it; in a row they can be the steps of a process. The heading level follows the section heading (usually 3).',
    example: { icon: 'truck', title: 'Доставка до вратата', text: 'В целия град, още същия ден.' },
  },
  labels: {
    bg: {
      name: 'Предимство',
      description: 'Иконка, кратко заглавие и изречение – какво предлагате или защо вас.',
      props: {
        icon: {
          label: 'Иконка',
          options: {
            accessibility: 'Достъпност',
            award: 'Награда',
            book: 'Книга',
            briefcase: 'Куфарче',
            cake: 'Торта',
            calendar: 'Календар',
            camera: 'Фотоапарат',
            check: 'Отметка',
            clock: 'Часовник',
            code: 'Код',
            coffee: 'Кафе',
            globe: 'Глобус',
            graduation: 'Шапка за завършване',
            hammer: 'Чук',
            handshake: 'Ръкостискане',
            heart: 'Сърце',
            home: 'Къща',
            leaf: 'Листо',
            lightbulb: 'Крушка',
            mail: 'Плик',
            'map-pin': 'Място на картата',
            message: 'Съобщение',
            music: 'Музика',
            palette: 'Палитра',
            paw: 'Лапичка',
            phone: 'Телефон',
            rocket: 'Ракета',
            shield: 'Щит',
            shop: 'Торбичка за покупки',
            sparkles: 'Искри',
            star: 'Звезда',
            sun: 'Слънце',
            trophy: 'Купа',
            truck: 'Камион',
            users: 'Хора',
            food: 'Прибори',
          },
        },
        title: { label: 'Заглавие' },
        text: { label: 'Текст' },
        level: { label: 'Ниво на заглавието', help: 'Обикновено 3 – под заглавието на секцията.' },
        layout: {
          label: 'Подредба',
          options: { stacked: 'Иконката отгоре', beside: 'Иконката отстрани' },
        },
      },
    },
    en: {
      name: 'Feature',
      description: 'An icon, a short heading and a sentence – what you offer or why to choose you.',
      props: {
        icon: {
          label: 'Icon',
          options: {
            accessibility: 'Accessibility',
            award: 'Award',
            book: 'Book',
            briefcase: 'Briefcase',
            cake: 'Cake',
            calendar: 'Calendar',
            camera: 'Camera',
            check: 'Check',
            clock: 'Clock',
            code: 'Code',
            coffee: 'Coffee',
            globe: 'Globe',
            graduation: 'Graduation cap',
            hammer: 'Hammer',
            handshake: 'Handshake',
            heart: 'Heart',
            home: 'House',
            leaf: 'Leaf',
            lightbulb: 'Light bulb',
            mail: 'Envelope',
            'map-pin': 'Map pin',
            message: 'Message',
            music: 'Music',
            palette: 'Palette',
            paw: 'Paw',
            phone: 'Phone',
            rocket: 'Rocket',
            shield: 'Shield',
            shop: 'Shopping bag',
            sparkles: 'Sparkles',
            star: 'Star',
            sun: 'Sun',
            trophy: 'Trophy',
            truck: 'Truck',
            users: 'People',
            food: 'Cutlery',
          },
        },
        title: { label: 'Heading' },
        text: { label: 'Text' },
        level: { label: 'Heading level', help: 'Usually 3 – under the heading of the section.' },
        layout: {
          label: 'Layout',
          options: { stacked: 'Icon on top', beside: 'Icon at the side' },
        },
      },
    },
  },
});
