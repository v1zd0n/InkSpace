import { z } from 'zod';

import { defineBlock } from '../defineBlock.js';

/**
 * The root of every page (not one of the blocks people add). The menu comes before <main> (as
 * the header), everything else except footers goes into <main>, and footers come after it, so
 * screen readers find the header, the main content and the footer as separate landmarks. A skip
 * link to <main> comes first.
 */
export default defineBlock({
  type: 'page',
  category: 'structure',
  props: z.object({}),
  defaults: {},
  allowedChildren: ['navigation', 'scene', 'section', 'marquee', 'columns', 'spacer', 'footer'],
  styles: [],
  render: (block, ctx) => {
    const outside = new Set(['navigation', 'footer']);
    const headers = block.children.filter((child) => child.type === 'navigation');
    const content = block.children.filter((child) => !outside.has(child.type));
    const footers = block.children.filter((child) => child.type === 'footer');
    return (
      `<a class="skip-link" href="#main">${ctx.esc(ctx.strings.skipToContent)}</a>` +
      headers.map((child) => ctx.render(child)).join('') +
      `<main id="main" tabindex="-1" class="${ctx.cls(block)}"${ctx.attrs(block)}>` +
      `${content.map((child) => ctx.render(child)).join('')}</main>` +
      footers.map((child) => ctx.render(child)).join('')
    );
  },
  // Bands and edges may reach past the sides: they are cut there, never scroll the page sideways.
  css: ':where(.t-page) { display: block; overflow-x: clip; }\n:where(.t-page:focus) { outline: none; }',
  a11y: [
    {
      id: 'page-one-h1',
      check: (_block, { headingLevels }) => {
        const count = headingLevels.filter((level) => level === 1).length;
        return count === 1 ? null : { severity: 'warning', params: { count } };
      },
    },
  ],
  sketch: [],
  docs: {
    purpose:
      'The root of a page. Holds the menu, sections, rows of columns, spacers and the footer.',
    whenToUse: 'Created with every page; never added by hand.',
    example: {},
  },
  labels: {
    bg: { name: 'Страница', description: 'Цялата страница.', props: {} },
    en: { name: 'Page', description: 'The whole page.', props: {} },
  },
});
