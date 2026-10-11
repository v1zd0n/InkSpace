import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

export interface MenuLink {
  label: string;
  href: string;
}

/**
 * The links of a menu, written one per line as "text | address" (a plain list people can edit
 * in one text field). A line without an address links to the top of the page.
 */
export function parseMenuLinks(text: string): MenuLink[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bar = line.lastIndexOf('|');
      if (bar === -1) return { label: line, href: '#' };
      return { label: line.slice(0, bar).trim(), href: line.slice(bar + 1).trim() || '#' };
    })
    .filter((link) => link.label);
}

/**
 * The site's menu at the top of the page. The page renders it before <main>, so it becomes the
 * header landmark; the links are a plain list in a named <nav>, which works without scripts and
 * wraps onto more lines on phones.
 */
export default defineBlock({
  type: 'navigation',
  category: 'structure',
  props: z.object({
    brand: z.string().max(80).optional().describe('brand'),
    links: z.string().max(2000).describe('links').meta({ control: 'textarea' }),
  }),
  defaults: { links: 'Начало | #main\nЗа нас | #za-nas\nКонтакти | #kontakti' },
  allowedChildren: [],
  styles: ['backgroundColor', 'color', 'paddingBlock', 'hidden'],
  render: (block, ctx) => {
    const brand = block.props.brand?.trim();
    const items = parseMenuLinks(block.props.links)
      .map(({ label, href }) => {
        const url = ctx.url(href);
        // An address that is not allowed (e.g. javascript:) stays text, out of the Tab order.
        return url
          ? `<li><a href="${ctx.esc(url)}">${ctx.esc(label)}</a></li>`
          : `<li><span>${ctx.esc(label)}</span></li>`;
      })
      .join('');
    return (
      `<header class="${ctx.cls(block)}"${ctx.attrs(block)}>` +
      (brand ? `<p class="t-navigation__brand">${ctx.esc(brand)}</p>` : '') +
      `<nav aria-label="${ctx.esc(ctx.strings.mainMenu)}">` +
      (items ? `<ul class="t-navigation__links">${items}</ul>` : '') +
      '</nav></header>'
    );
  },
  css: [
    ':where(.t-navigation) { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2) var(--space-6); padding: var(--space-4); }',
    ':where(.t-navigation__brand) { margin: 0; font-family: var(--font-heading); font-size: var(--text-lg); font-weight: 700; }',
    ':where(.t-navigation__links) { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-4); margin: 0; padding: 0; list-style: none; }',
    ':where(.t-navigation__links a) { display: inline-block; padding-block: var(--space-2); font-weight: 600; }',
  ].join('\n'),
  a11y: [
    {
      id: 'navigation-links',
      check: (block) => (parseMenuLinks(block.props.links).length ? null : { severity: 'warning' }),
    },
  ],
  sketch: [
    { shape: 'hamburger', score: 0.85 },
    { shape: 'rectangle', position: 'top', fullWidth: true, contains: 'line', score: 0.8 },
  ],
  docs: {
    purpose: 'The menu at the top of the page with links to its parts or to other pages.',
    whenToUse:
      'Once per page, as its first block. Keep the link texts short; one link per line as "text | address".',
    example: { brand: 'Пекарна „Слънце“', links: 'Хляб | #hlyab\nКонтакти | #kontakti' },
  },
  labels: {
    bg: {
      name: 'Меню',
      description: 'Връзки към частите на сайта, най-горе на страницата.',
      props: {
        brand: { label: 'Име на сайта', help: 'Показва се до връзките. Може да остане празно.' },
        links: {
          label: 'Връзки',
          help: 'По една на ред: текст | адрес, например „За нас | #za-nas“.',
        },
      },
    },
    en: {
      name: 'Menu',
      description: 'Links to the parts of the site, at the top of the page.',
      props: {
        brand: { label: 'Site name', help: 'Shown next to the links. Can stay empty.' },
        links: {
          label: 'Links',
          help: 'One per line: text | address, for example “About us | #about”.',
        },
      },
    },
  },
});
