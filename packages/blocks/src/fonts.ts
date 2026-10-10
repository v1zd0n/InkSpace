/** A font sites can use. Every font here supports Cyrillic. */
export interface FontInfo {
  readonly id: string;
  /** Name shown in the theme editor. */
  readonly name: string;
  /** CSS font-family list, with fallbacks. */
  readonly family: string;
  readonly category: 'sans' | 'serif' | 'mono';
  /** "system" fonts are already on the visitor's device and need no download. */
  readonly licence: 'system' | 'OFL-1.1' | 'Apache-2.0';
}

/** Fonts on every device; the theme editor (A9) adds web fonts with open licences. */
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
];

const fallbackFont = fonts[0] as FontInfo;

/** The font with this id, or the default system sans font for unknown ids. */
export function fontById(id: string): FontInfo {
  return fonts.find((font) => font.id === id) ?? fallbackFont;
}
