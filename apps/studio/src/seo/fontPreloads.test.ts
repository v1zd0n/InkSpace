import { describe, expect, it } from 'vitest';

import { fontPreloadTags } from './fontPreloads';

describe('font preloads', () => {
  it('preloads only the Cyrillic fonts of the first screen', () => {
    const tags = fontPreloadTags([
      'assets/index-abc.js',
      'assets/unbounded-cyrillic-wght-normal-C627f1f8.woff2',
      'assets/unbounded-latin-wght-normal-D5afBTBx.woff2',
      'assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2',
      'assets/caveat-cyrillic-wght-normal-D5lnP6kL.woff2',
      'assets/andika-cyrillic-400-normal-x1.woff2',
    ]);
    expect(tags.map((tag) => tag.attrs.href)).toEqual([
      '/assets/caveat-cyrillic-wght-normal-D5lnP6kL.woff2',
      '/assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2',
      '/assets/unbounded-cyrillic-wght-normal-C627f1f8.woff2',
    ]);
    expect(tags[0]).toEqual({
      tag: 'link',
      attrs: {
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        href: '/assets/caveat-cyrillic-wght-normal-D5lnP6kL.woff2',
        crossorigin: '',
      },
      injectTo: 'head',
    });
  });
});
