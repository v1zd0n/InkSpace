import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';
import { fontById } from '../fonts.js';

/**
 * How the accent word of a heading stands out: written by hand (Caveat), in a calligraphic hand
 * (Marck Script), marked as with a highlighter, or underlined with a wavy line.
 */
export const accentStyles = ['script', 'elegant', 'highlight', 'underline'] as const;
export type AccentStyle = (typeof accentStyles)[number];

/** The handwriting font each accent style needs, if any. */
const accentFonts: Partial<Record<AccentStyle, string>> = {
  script: 'caveat',
  elegant: 'marck-script',
};

/** The accent words as they are found in the text: trimmed, and only when the text has them. */
function accentOf(text: string, accent: string | undefined): string | null {
  const word = accent?.trim();
  return word && text.includes(word) ? word : null;
}

/**
 * The heading's text with its accent word wrapped (the first time it occurs). Every part goes
 * through `esc` before it is wrapped, so the words never become markup.
 */
export function accentHtml(
  text: string,
  accent: string | undefined,
  style: AccentStyle,
  esc: (value: string) => string,
): string {
  const word = accentOf(text, accent);
  if (!word) return esc(text);
  const at = text.indexOf(word);
  return `${esc(text.slice(0, at))}<em class="t-heading__accent t-heading__accent--${style}">${esc(word)}</em>${esc(text.slice(at + word.length))}`;
}

export default defineBlock({
  type: 'heading',
  category: 'content',
  props: z.object({
    text: z.string().min(1).max(200).describe('text'),
    level: z.number().int().min(1).max(6).describe('level'),
    eyebrow: z.string().max(60).optional().describe('eyebrow'),
    accent: z.string().max(60).optional().describe('accent'),
    accentStyle: z.enum(accentStyles).optional().describe('accentStyle'),
  }),
  defaults: { text: 'Заглавие', level: 2 },
  allowedChildren: [],
  styles: ['color', 'fontFamily', 'fontSize', 'fontWeight', 'textAlign', 'hidden'],
  render: (block, ctx) => {
    const { level, text } = block.props;
    const words = accentHtml(
      text,
      block.props.accent,
      block.props.accentStyle ?? 'script',
      ctx.esc,
    );
    const eyebrow = block.props.eyebrow?.trim();
    if (!eyebrow)
      return `<h${level} class="${ctx.cls(block)}"${ctx.attrs(block)}>${words}</h${level}>`;
    // A small line above the title ("01 · Програмата") belongs to it but is not part of its
    // name: <hgroup> keeps it out of the heading that screen readers list.
    return (
      `<hgroup class="${ctx.cls(block, 't-heading--group')}"${ctx.attrs(block)}>` +
      `<p class="t-heading__eyebrow">${ctx.esc(eyebrow)}</p>` +
      `<h${level} class="t-heading__title">${words}</h${level}></hgroup>`
    );
  },
  headingLevel: (props) => props.level,
  fonts: (block) => {
    if (!accentOf(block.props.text, block.props.accent)) return [];
    const font = accentFonts[block.props.accentStyle ?? 'script'];
    return font ? [font] : [];
  },
  css: [
    ':where(.t-heading, .t-heading--group > .t-heading__title, .t-heading__eyebrow) { min-inline-size: 0; overflow-wrap: anywhere; hyphens: auto; }',
    ':where(.t-heading--group > .t-heading__title, .t-heading) { text-wrap: balance; }',
    ':where(h1.t-heading, .t-heading--group:has(> h1)) { font-size: var(--text-3xl); }',
    ':where(h2.t-heading, .t-heading--group:has(> h2)) { font-size: var(--text-2xl); }',
    ':where(h3.t-heading, .t-heading--group:has(> h3)) { font-size: var(--text-xl); }',
    ':where(h4.t-heading, h5.t-heading, h6.t-heading, .t-heading--group:has(> :is(h4, h5, h6))) { font-size: var(--text-lg); }',
    ':where(.t-heading--group) { margin: 0 0 var(--space-3); }',
    ':where(.t-heading--group > .t-heading__title) { margin: 0; font-size: inherit; }',
    // The small line above: the main colour, in spaced capitals; on a coloured band it takes the
    // band's text colour, which is always readable there.
    ':where(.t-heading__eyebrow) { margin: 0 0 var(--space-2); font-family: var(--font-body); font-size: var(--text-sm); font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--color-primary); }',
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark, .t-section--overlay-light) :where(.t-heading__eyebrow) { color: inherit; }',
    ':where(.t-heading__accent) { font-style: normal; }',
    `:where(.t-heading__accent--script) { font-family: ${fontById('caveat').family}; font-size: 1.18em; font-weight: 700; line-height: 1; color: var(--color-accent); }`,
    `:where(.t-heading__accent--elegant) { font-family: ${fontById('marck-script').family}; font-size: 1.12em; font-weight: 400; line-height: 1; color: var(--color-accent); }`,
    ':where(.t-heading__accent--highlight) { padding-inline: 0.08em; background: linear-gradient(transparent 56%, color-mix(in srgb, var(--color-accent) 32%, transparent) 56% 92%, transparent 92%); box-decoration-break: clone; }',
    ':where(.t-heading__accent--underline) { text-decoration: underline wavy var(--color-accent); text-decoration-thickness: 0.07em; text-underline-offset: 0.18em; text-decoration-skip-ink: none; }',
    // On a coloured band the accent colour may not read: there the word keeps the band's colour.
    ':where(.t-section--brand, .t-section--dark, .t-section--overlay-dark) :where(.t-heading__accent--script, .t-heading__accent--elegant) { color: inherit; }',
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
      'Level 1 once per page for its main title, level 2 for sections, level 3 inside them. Never skip a level. An eyebrow ("01 · The programme") numbers the chapters of a page; one accent word per page or section (e.g. the place or the feeling) written by hand gives the title a voice – use it sparingly.',
    example: {
      text: 'Хлябът на нашата улица',
      level: 1,
      eyebrow: 'Пекарна от 1998',
      accent: 'нашата улица',
      accentStyle: 'script',
    },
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
        eyebrow: {
          label: 'Надпис над заглавието',
          help: 'Кратък ред с малки главни букви, например „01 · Програмата“. Не е част от името на заглавието.',
        },
        accent: {
          label: 'Дума за акцент',
          help: 'Дума или няколко думи от текста, които да изпъкнат, например „нашата улица“.',
        },
        accentStyle: {
          label: 'Вид на акцента',
          options: {
            script: 'Написана на ръка',
            elegant: 'Калиграфска',
            highlight: 'Маркирана',
            underline: 'Подчертана с вълничка',
          },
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
        eyebrow: {
          label: 'Line above the heading',
          help: 'A short line in small capitals, such as “01 · The programme”. It is not part of the heading’s name.',
        },
        accent: {
          label: 'Accent words',
          help: 'A word or a few words of the text that stand out, such as “our street”.',
        },
        accentStyle: {
          label: 'Accent style',
          options: {
            script: 'Handwritten',
            elegant: 'Calligraphic',
            highlight: 'Highlighted',
            underline: 'Wavy underline',
          },
        },
      },
    },
  },
});
