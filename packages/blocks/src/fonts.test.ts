import { defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { tokenCss } from './css.js';
import { fontById, fontFaceCss, fontFiles, fonts } from './fonts.js';

describe('fonts', () => {
  it('has unique ids that fit the token format, and a licence for every font', () => {
    const ids = fonts.map((font) => font.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const font of fonts) {
      expect(font.id).toMatch(/^[a-z0-9-]{1,40}$/);
      expect(['system', 'OFL-1.1', 'Apache-2.0']).toContain(font.licence);
      expect(Boolean(font.webFont), font.id).toBe(font.licence !== 'system');
    }
  });

  it('names a web font first in its family, with fallbacks after it', () => {
    expect(fontById('pt-serif').family).toBe("'PT Serif', Georgia, 'Times New Roman', serif");
    expect(fontById('montserrat').family).toBe("'Montserrat', system-ui, sans-serif");
    expect(fontById('nothing-like-this').id).toBe('system-sans');
  });

  it('lists the Cyrillic and Latin files of each web font once, none for system fonts', () => {
    expect(fontFiles(['system-sans', 'system-serif'])).toEqual([]);
    const files = fontFiles(['pt-sans', 'pt-sans', 'system-sans']);
    expect(files.map((file) => file.path)).toEqual([
      '@fontsource/pt-sans/files/pt-sans-cyrillic-400-normal.woff2',
      '@fontsource/pt-sans/files/pt-sans-cyrillic-700-normal.woff2',
      '@fontsource/pt-sans/files/pt-sans-latin-400-normal.woff2',
      '@fontsource/pt-sans/files/pt-sans-latin-700-normal.woff2',
    ]);
  });

  it('writes @font-face rules with the address of each file and its characters', () => {
    const css = fontFaceCss(['lora'], (file) => `/fonts/${file.subset}-${file.weight}.woff2`);
    expect(css.match(/@font-face/g)).toHaveLength(4);
    expect(css).toContain("font-family: 'Lora';");
    expect(css).toContain('src: url("/fonts/cyrillic-700.woff2") format(\'woff2\');');
    expect(css).toContain('unicode-range: U+0301,U+0400-045F');
    expect(css).toContain('font-display: swap;');
  });

  it('leaves out files without an address, and system fonts entirely', () => {
    expect(fontFaceCss(['lora'], () => undefined)).toBe('');
    expect(fontFaceCss(['system-sans'], () => 'x')).toBe('');
  });

  it('puts the font families into the token CSS', () => {
    const css = tokenCss({ ...defaultTokens, fonts: { heading: 'lora', body: 'noto-sans' } });
    expect(css).toContain("--font-heading: 'Lora', Georgia, 'Times New Roman', serif;");
    expect(css).toContain("--font-body: 'Noto Sans', system-ui, sans-serif;");
  });
});
