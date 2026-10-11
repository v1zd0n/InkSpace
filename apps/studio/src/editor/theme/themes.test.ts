import { fontById } from '@ssb/blocks';
import { defaultTokens, tokensSchema } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import {
  checkPairs,
  contrastLevel,
  contrastPartner,
  matchingPreset,
  presetIds,
  presets,
  radiusOptions,
  spacingOptions,
} from './themes';

describe('theme presets', () => {
  it('are valid design tokens with known fonts', () => {
    for (const id of presetIds) {
      expect(tokensSchema.safeParse(presets[id]).success, id).toBe(true);
      expect(fontById(presets[id].fonts.heading).id, id).toBe(presets[id].fonts.heading);
      expect(fontById(presets[id].fonts.body).id, id).toBe(presets[id].fonts.body);
    }
  });

  it('pass WCAG AA for every pair people read, in every preset', () => {
    for (const id of presetIds) {
      for (const { id: pair, check } of checkPairs(presets[id])) {
        expect(check.ratio, `${id}: ${pair}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('give the high contrast theme at least 7:1 (AAA) everywhere', () => {
    for (const { id, check } of checkPairs(presets.highContrast)) {
      expect(check.ratio, id).toBeGreaterThanOrEqual(7);
    }
  });

  it('start from the classic theme, and know which preset tokens are', () => {
    expect(presets.classic).toEqual(defaultTokens);
    expect(matchingPreset(defaultTokens)).toBe('classic');
    expect(matchingPreset(presets.calm)).toBe('calm');
    expect(
      matchingPreset({ ...defaultTokens, colors: { ...defaultTokens.colors, text: '#000000' } }),
    ).toBeNull();
  });
});

describe('contrast pairs', () => {
  it('check text, link colours and primary buttons', () => {
    const pairs = checkPairs(defaultTokens);
    expect(pairs.map(({ id }) => id)).toEqual(['text', 'primary', 'secondary', 'accent', 'button']);
    expect(pairs[0]?.check.normalText).toBe(true);
    const weak = checkPairs({
      ...defaultTokens,
      colors: { ...defaultTokens.colors, primary: '#7f7f7f' },
    });
    expect(weak.find(({ id }) => id === 'primary')?.check.normalText).toBe(false);
    expect(weak.find(({ id }) => id === 'button')?.check.normalText).toBe(false);
  });

  it('sorts a ratio into readable, large text only, or not readable', () => {
    expect(contrastLevel({ ratio: 5, normalText: true, largeText: true })).toBe('pass');
    expect(contrastLevel({ ratio: 3.5, normalText: false, largeText: true })).toBe('large');
    expect(contrastLevel({ ratio: 2, normalText: false, largeText: false })).toBe('fail');
  });

  it('read every colour against the background, and the background against the text', () => {
    expect(contrastPartner(defaultTokens, 'primary')).toEqual({ colour: '#ffffff', role: 'text' });
    expect(contrastPartner(defaultTokens, 'background')).toEqual({
      colour: '#1a1d21',
      role: 'background',
    });
  });
});

describe('spacing and radius choices', () => {
  it('stay inside what the tokens allow and include the defaults', () => {
    for (const { unit } of spacingOptions) {
      expect(tokensSchema.shape.spacing.safeParse({ unit }).success).toBe(true);
    }
    expect(spacingOptions.some(({ unit }) => unit === defaultTokens.spacing.unit)).toBe(true);
    expect(
      radiusOptions.some(
        ({ radii }) => JSON.stringify(radii) === JSON.stringify(defaultTokens.radii),
      ),
    ).toBe(true);
  });
});
