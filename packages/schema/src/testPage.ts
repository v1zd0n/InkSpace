import { createBlock } from './block.js';
import { createPage, type Page } from './page.js';

/**
 * A small page for tests (not exported from the package):
 *
 *   root (page)
 *   ├─ hero (section)
 *   │  ├─ title (heading)
 *   │  └─ intro (text)
 *   ├─ cols (columns)
 *   │  ├─ left (column) ─ photo (image)
 *   │  └─ right (column)
 *   └─ foot (footer)
 */
export function testPage(): Page {
  return createPage({
    id: 'home',
    title: 'Начало',
    children: [
      createBlock('section', {
        id: 'hero',
        meta: { name: 'Начало на страницата' },
        children: [
          createBlock('heading', {
            id: 'title',
            props: { text: 'Моята история', level: 1 },
            style: { base: { textAlign: 'center' }, mobile: { fontSize: 'xl' } },
          }),
          createBlock('text', {
            id: 'intro',
            props: { text: 'Аз съм учителка по история и обичам да пътувам из цяла България.' },
          }),
        ],
      }),
      createBlock('columns', {
        id: 'cols',
        children: [
          createBlock('column', {
            id: 'left',
            style: { base: { span: 6 } },
            children: [
              createBlock('image', {
                id: 'photo',
                props: { src: '/media/klas.jpg', alt: 'Учениците пред музея' },
              }),
            ],
          }),
          createBlock('column', { id: 'right', style: { base: { span: 6 } } }),
        ],
      }),
      createBlock('footer', { id: 'foot', props: { text: '© 2026 Мария' } }),
    ],
  });
}
