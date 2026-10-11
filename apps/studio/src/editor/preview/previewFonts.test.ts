import { fontFiles, fonts } from '@ssb/blocks';
import { describe, expect, it } from 'vitest';

import { fontFileUrls, previewFontCss, toDataUrl } from './previewFonts';

describe('preview fonts', () => {
  it('knows where every file of every web font is', () => {
    const webFonts = fonts.filter((font) => font.webFont).map((font) => font.id);
    expect(webFonts.length).toBeGreaterThan(0);
    for (const file of fontFiles(webFonts)) {
      expect(fontFileUrls, file.path).toHaveProperty([file.path]);
    }
  });

  it('turns file bytes into a data: URL', () => {
    expect(toDataUrl(new Uint8Array([0, 1, 2]).buffer)).toBe('data:font/woff2;base64,AAEC');
    const big = new Uint8Array(100_000).fill(65);
    expect(toDataUrl(big.buffer)).toMatch(/^data:font\/woff2;base64,QUFB/);
  });

  it('writes @font-face rules with data: URLs for the web fonts of the theme', async () => {
    const asked: string[] = [];
    const css = await previewFontCss(['pt-serif', 'system-sans'], async (path) => {
      asked.push(path);
      return 'data:font/woff2;base64,AA==';
    });
    expect(asked).toHaveLength(4);
    expect(css.match(/@font-face/g)).toHaveLength(4);
    expect(css).toContain("font-family: 'PT Serif';");
    expect(css).toContain('url("data:font/woff2;base64,AA==")');
  });

  it('loads nothing for system fonts, and leaves out files that cannot load', async () => {
    expect(await previewFontCss(['system-sans', 'system-serif'], async () => 'x')).toBe('');
    expect(await previewFontCss(['lora'], async () => undefined)).toBe('');
  });
});
