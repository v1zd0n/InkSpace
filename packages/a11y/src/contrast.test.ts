import { describe, expect, it } from 'vitest';

import { hslToRgb, parseHex, rgbToHsl, toHex } from './colour.js';
import { checkContrast, contrastRatio, fixContrast, relativeLuminance } from './contrast.js';

describe('colour conversions', () => {
  it('reads long and short hex codes, in any case', () => {
    expect(parseHex('#1d4ed8')).toEqual({ r: 29, g: 78, b: 216 });
    expect(parseHex('#1D4ED8')).toEqual({ r: 29, g: 78, b: 216 });
    expect(parseHex(' #fa0 ')).toEqual({ r: 255, g: 170, b: 0 });
    expect(parseHex('1d4ed8')).toBeNull();
    expect(parseHex('#12345')).toBeNull();
    expect(parseHex('red')).toBeNull();
  });

  it('writes lower-case #rrggbb and clamps channels', () => {
    expect(toHex({ r: 29, g: 78, b: 216 })).toBe('#1d4ed8');
    expect(toHex({ r: -4, g: 300, b: 7.6 })).toBe('#00ff08');
  });

  it('converts between RGB and HSL', () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(rgbToHsl({ r: 128, g: 128, b: 128 })).toMatchObject({ h: 0, s: 0 });
    expect(hslToRgb({ h: 120, s: 100, l: 25 })).toEqual({ r: 0, g: 128, b: 0 });
    expect(hslToRgb({ h: 240, s: 100, l: 50 })).toEqual({ r: 0, g: 0, b: 255 });
    for (const hex of ['#1d4ed8', '#0f766e', '#b45309', '#1a1d21', '#ffffff', '#000000']) {
      expect(toHex(hslToRgb(rgbToHsl(parseHex(hex)!)))).toBe(hex);
    }
  });
});

describe('contrastRatio', () => {
  it('gives the known ratios of well-known colour pairs', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    // The lightest grey that passes AA on white, and the next one that does not.
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
    expect(contrastRatio('#0000ff', '#ffffff')).toBeCloseTo(8.59, 2);
    expect(contrastRatio('#ff0000', '#ffffff')).toBeCloseTo(4, 2);
    expect(contrastRatio('#ffff00', '#ffffff')).toBeCloseTo(1.07, 2);
  });

  it('does not depend on the order of the colours', () => {
    expect(contrastRatio('#1d4ed8', '#ffffff')).toBe(contrastRatio('#ffffff', '#1d4ed8'));
  });

  it('uses the WCAG luminance', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBe(1);
    expect(relativeLuminance({ r: 0, g: 255, b: 0 })).toBeCloseTo(0.7152, 4);
  });

  it('refuses things that are not colours', () => {
    expect(() => contrastRatio('red', '#ffffff')).toThrow(/is not a colour/);
  });
});

describe('checkContrast', () => {
  it('says whether normal and large text are readable (AA)', () => {
    expect(checkContrast('#767676', '#ffffff')).toMatchObject({
      normalText: true,
      largeText: true,
    });
    expect(checkContrast('#777777', '#ffffff')).toMatchObject({
      normalText: false,
      largeText: true,
    });
    expect(checkContrast('#ffff00', '#ffffff')).toMatchObject({
      normalText: false,
      largeText: false,
    });
  });

  it('passes the default theme text and link colours on the default background', () => {
    for (const colour of ['#1a1d21', '#1d4ed8', '#0f766e', '#b45309']) {
      expect(checkContrast(colour, '#ffffff').normalText, colour).toBe(true);
    }
  });
});

describe('fixContrast', () => {
  it('keeps a colour that already passes', () => {
    expect(fixContrast('#1D4ED8', '#ffffff')).toBe('#1d4ed8');
  });

  it('darkens a grey on white by the smallest step that passes', () => {
    expect(fixContrast('#777777', '#ffffff')).toBe('#747474');
  });

  it('keeps the hue and the saturation of a colour', () => {
    const fixed = fixContrast('#ff0000', '#ffffff')!;
    expect(contrastRatio(fixed, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    const hsl = rgbToHsl(parseHex(fixed)!);
    expect(hsl.h).toBeCloseTo(0, 0);
    expect(hsl.s).toBeGreaterThan(95);
  });

  it('lightens text on a dark background', () => {
    const fixed = fixContrast('#555555', '#000000')!;
    expect(contrastRatio(fixed, '#000000')).toBeGreaterThanOrEqual(4.5);
    expect(relativeLuminance(fixed)).toBeGreaterThan(relativeLuminance('#555555'));
  });

  it('reaches the large-text target with a smaller change', () => {
    const large = fixContrast('#aaaaaa', '#ffffff', 3)!;
    const normal = fixContrast('#aaaaaa', '#ffffff')!;
    expect(contrastRatio(large, '#ffffff')).toBeGreaterThanOrEqual(3);
    expect(relativeLuminance(large)).toBeGreaterThan(relativeLuminance(normal));
  });

  it('gives up when no lightness can reach the target', () => {
    expect(fixContrast('#808080', '#777777', 21)).toBeNull();
  });
});
