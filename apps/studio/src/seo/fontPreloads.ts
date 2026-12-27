/**
 * The fonts of the start page's first screen, in Cyrillic: the title (Unbounded), the text
 * (Manrope) and the handwriting (Caveat). The style sheet names them only after it has loaded;
 * preloaded from the page itself they arrive sooner, so the first screen is drawn in them and
 * does not move when they come.
 */
const firstScreenFonts = /(?:^|\/)(?:unbounded|manrope|caveat)-cyrillic-wght-normal-[\w-]+\.woff2$/;

/** The `<link rel="preload">` tags for those fonts among the files of the build. */
export function fontPreloadTags(fileNames: Iterable<string>, base = '/') {
  return [...fileNames]
    .filter((name) => firstScreenFonts.test(name))
    .sort()
    .map((name) => ({
      tag: 'link',
      attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: base + name, crossorigin: '' },
      injectTo: 'head' as const,
    }));
}
