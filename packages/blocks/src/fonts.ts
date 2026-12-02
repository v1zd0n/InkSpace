/** A font weight the web fonts come in: regular text and bold. */
export type FontWeight = 400 | 700;

/** A font sites can use. Every font here supports Cyrillic. */
export interface FontInfo {
  readonly id: string;
  /** Name shown in the theme editor, and the family name of a web font. */
  readonly name: string;
  /** CSS font-family list, with fallbacks. */
  readonly family: string;
  /**
   * Text fonts are offered for headings and body text; a script font only writes the handwritten
   * word of a heading (the heading block's accent), so the theme editor does not offer it.
   */
  readonly category: 'sans' | 'serif' | 'mono' | 'script';
  /** "system" fonts are already on the visitor's device and need no download. */
  readonly licence: 'system' | 'OFL-1.1' | 'Apache-2.0';
  /**
   * Web fonts come from a Fontsource package (self-hosted, no requests to Google): its files
   * are `<package>/files/<id>-<subset>-<weight>-normal.woff2`.
   */
  readonly webFont?: { readonly package: string; readonly weights: readonly FontWeight[] };
}

/** What the browser uses until a web font has loaded, or when it cannot load. */
const fallbacks = {
  sans: 'system-ui, sans-serif',
  serif: "Georgia, 'Times New Roman', serif",
  script: "'Segoe Print', 'Bradley Hand', cursive",
} as const;

/** A Fontsource web font; display fonts that are drawn in one weight only come in regular. */
const webFont = (
  id: string,
  name: string,
  category: keyof typeof fallbacks,
  weights: readonly FontWeight[] = [400, 700],
): FontInfo => ({
  id,
  name,
  family: `'${name}', ${fallbacks[category]}`,
  category,
  licence: 'OFL-1.1',
  webFont: { package: `@fontsource/${id}`, weights },
});

/**
 * Fonts on every device, then web fonts with Cyrillic letters, all under the SIL Open Font
 * License, which allows using and shipping them with any site.
 */
export const fonts: readonly FontInfo[] = [
  {
    id: 'system-sans',
    name: 'System Sans',
    family:
      "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', 'Helvetica Neue', Arial, sans-serif",
    category: 'sans',
    licence: 'system',
  },
  {
    id: 'system-serif',
    name: 'System Serif',
    family: "Georgia, Cambria, 'Times New Roman', 'Noto Serif', serif",
    category: 'serif',
    licence: 'system',
  },
  {
    id: 'system-mono',
    name: 'System Mono',
    family: "ui-monospace, 'Cascadia Mono', Consolas, 'Noto Sans Mono', monospace",
    category: 'mono',
    licence: 'system',
  },
  webFont('noto-sans', 'Noto Sans', 'sans'),
  webFont('pt-sans', 'PT Sans', 'sans'),
  webFont('montserrat', 'Montserrat', 'sans'),
  webFont('comfortaa', 'Comfortaa', 'sans'),
  webFont('pt-serif', 'PT Serif', 'serif'),
  webFont('lora', 'Lora', 'serif'),
  // For sites with a character of their own: display faces for titles and text faces that
  // carry them (the snail's design directions pair them; see docs/fonts.md).
  webFont('unbounded', 'Unbounded', 'sans'),
  webFont('dela-gothic-one', 'Dela Gothic One', 'sans', [400]),
  webFont('playfair-display', 'Playfair Display', 'serif'),
  webFont('cormorant-garamond', 'Cormorant Garamond', 'serif'),
  webFont('prata', 'Prata', 'serif', [400]),
  webFont('yeseva-one', 'Yeseva One', 'serif', [400]),
  webFont('alegreya', 'Alegreya', 'serif'),
  webFont('literata', 'Literata', 'serif'),
  webFont('rubik', 'Rubik', 'sans'),
  webFont('onest', 'Onest', 'sans'),
  webFont('manrope', 'Manrope', 'sans'),
  webFont('jost', 'Jost', 'sans'),
  webFont('tenor-sans', 'Tenor Sans', 'sans', [400]),
  webFont('oswald', 'Oswald', 'sans'),
  // Handwriting, only for the accent word of a heading.
  webFont('caveat', 'Caveat', 'script'),
  webFont('marck-script', 'Marck Script', 'script', [400]),
];

/** The fonts the theme editor offers for headings and body text (not the script fonts). */
export const textFonts: readonly FontInfo[] = fonts.filter((font) => font.category !== 'script');

/**
 * The weight of headings in a font: bold where the font has a bold, else its one weight – a
 * display face drawn in one weight must not be made bold by the browser.
 */
export function headingWeight(id: string): FontWeight {
  const weights = fontById(id).webFont?.weights;
  return !weights || weights.includes(700) ? 700 : 400;
}

const fallbackFont = fonts[0] as FontInfo;

/** The font with this id, or the default system sans font for unknown ids. */
export function fontById(id: string): FontInfo {
  return fonts.find((font) => font.id === id) ?? fallbackFont;
}

/**
 * The parts of a web font, by the characters they cover; the browser only downloads the parts a
 * page needs (Bulgarian text needs Cyrillic, digits and punctuation are in Latin).
 */
export const fontSubsets = {
  cyrillic: 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116',
  latin:
    'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
} as const;
export type FontSubset = keyof typeof fontSubsets;

/** One file of a web font: its path in the font package, e.g. for a bundler or the build. */
export interface FontFile {
  readonly font: FontInfo;
  readonly subset: FontSubset;
  readonly weight: FontWeight;
  /** `@fontsource/pt-sans/files/pt-sans-cyrillic-400-normal.woff2` */
  readonly path: string;
}

/** The files the given fonts need; system fonts need none. Each font is listed once. */
export function fontFiles(fontIds: readonly string[]): FontFile[] {
  const used = [...new Set(fontIds)].map(fontById).filter((font) => font.webFont);
  return used.flatMap((font) =>
    (Object.keys(fontSubsets) as FontSubset[]).flatMap((subset) =>
      (font.webFont?.weights ?? []).map((weight) => ({
        font,
        subset,
        weight,
        path: `${font.webFont?.package}/files/${font.id}-${subset}-${weight}-normal.woff2`,
      })),
    ),
  );
}

/**
 * @font-face rules for the web fonts among `fontIds`. `url` gives the address of each file
 * (a data: URL in the editor preview, a file next to the page on the published site); files
 * without an address are left out.
 */
export function fontFaceCss(
  fontIds: readonly string[],
  url: (file: FontFile) => string | undefined,
): string {
  return fontFiles(fontIds)
    .map((file) => {
      const src = url(file);
      if (!src) return '';
      return [
        '@font-face {',
        `  font-family: '${file.font.name}';`,
        '  font-style: normal;',
        `  font-weight: ${file.weight};`,
        '  font-display: swap;',
        `  src: url(${JSON.stringify(src)}) format('woff2');`,
        `  unicode-range: ${fontSubsets[file.subset]};`,
        '}',
      ].join('\n');
    })
    .filter(Boolean)
    .join('\n');
}
