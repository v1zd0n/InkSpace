import { describe, expect, it } from 'vitest';

import { measureBlocks } from './SiteBackdrop';

describe('where the blocks of the site are', () => {
  it('gives every block with its place from the top of the page', () => {
    const doc = document.implementation.createHTMLDocument('site');
    doc.body.innerHTML =
      '<section data-block-id="hero"><h1 data-block-id="title">Здравей</h1></section><p>Без блок</p>';
    const rects: Record<string, DOMRect> = {
      hero: new DOMRect(0, 10, 1280, 400),
      title: new DOMRect(40, 60, 600, 80),
    };
    for (const element of doc.querySelectorAll<HTMLElement>('[data-block-id]')) {
      element.getBoundingClientRect = () => rects[element.dataset.blockId!]!;
    }
    expect(measureBlocks(doc)).toEqual([
      { id: 'hero', x: 0, y: 10, width: 1280, height: 400 },
      { id: 'title', x: 40, y: 60, width: 600, height: 80 },
    ]);
  });
});
