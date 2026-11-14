import { newBlock } from '@ssb/blocks';
import { createPage } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { mockSiteCheck } from './siteCheck';

describe('the stand-in check of the published site', () => {
  it('finds links to missing pages, broken links to other sites and missing main headings', () => {
    const home = createPage({
      id: 'home',
      title: 'Начало',
      children: [
        newBlock('navigation', {
          id: 'menu',
          props: { links: 'Начало | /\nУслуги | /uslugi/\nЗа нас | /za-nas/' },
        }),
        newBlock('heading', { id: 'h', props: { text: 'Пекарна', level: 1 } }),
        newBlock('button', { id: 'b', props: { label: 'Там', href: 'https://nyama.example/' } }),
        newBlock('button', { id: 'c', props: { label: 'Тук', href: 'https://primer.bg/' } }),
      ],
    });
    const about = createPage({ id: 'about', title: 'За нас', slug: 'za-nas' });
    const check = mockSiteCheck([home, about], 'https://pekarna.example/');
    expect(check.problems).toEqual([
      {
        kind: 'missingFile',
        level: 'must',
        address: '/',
        pageId: 'home',
        pageTitle: 'Начало',
        blockId: 'menu',
        detail: '/uslugi/',
      },
      {
        kind: 'brokenExternal',
        level: 'must',
        address: '/',
        pageId: 'home',
        pageTitle: 'Начало',
        blockId: 'b',
        detail: 'https://nyama.example/',
      },
      { kind: 'noH1', level: 'should', address: '/za-nas/', pageId: 'about', pageTitle: 'За нас' },
    ]);
    expect(check).toMatchObject({ url: 'https://pekarna.example/', pages: 3 });
  });
});
