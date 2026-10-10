import { describe, expect, it } from 'vitest';

import {
  defaultTokens,
  parseTokenRef,
  spaceScale,
  spacingValue,
  tokensSchema,
  tokenVar,
} from './tokens.js';

describe('design tokens', () => {
  it('has valid defaults', () => {
    expect(tokensSchema.parse(defaultTokens)).toEqual(defaultTokens);
  });

  it('only accepts colours written as #rrggbb', () => {
    const colors = { ...defaultTokens.colors, primary: 'blue' };
    expect(tokensSchema.safeParse({ ...defaultTokens, colors }).success).toBe(false);
    const short = { ...defaultTokens.colors, primary: '#fff' };
    expect(tokensSchema.safeParse({ ...defaultTokens, colors: short }).success).toBe(false);
  });

  it('only accepts font ids that are safe in CSS', () => {
    const fonts = { heading: 'Arial; } body { display: none', body: 'system-sans' };
    expect(tokensSchema.safeParse({ ...defaultTokens, fonts }).success).toBe(false);
  });

  it('has ten spacing steps, growing', () => {
    expect(spaceScale).toHaveLength(10);
    expect([...spaceScale].sort((a, b) => a - b)).toEqual([...spaceScale]);
  });

  it('computes spacing values from the unit', () => {
    expect(spacingValue(0.25, 1)).toBe('0.25rem');
    expect(spacingValue(0.25, 4)).toBe('1rem');
    expect(spacingValue(0.5, 10)).toBe('12rem');
  });
});

describe('parseTokenRef', () => {
  it('recognises every kind of token', () => {
    expect(parseTokenRef('token:primary')).toEqual({ kind: 'color', name: 'primary' });
    expect(parseTokenRef('token:heading')).toEqual({ kind: 'font', name: 'heading' });
    expect(parseTokenRef('token:space-4')).toEqual({ kind: 'space', name: 'space-4', step: 4 });
    expect(parseTokenRef('token:radius-md')).toEqual({ kind: 'radius', name: 'md' });
  });

  it('returns null for anything else', () => {
    for (const value of [
      '#ffffff',
      'primary',
      'token:',
      'token:space-11',
      'token:radius-xl',
      'token:x',
    ]) {
      expect(parseTokenRef(value), value).toBeNull();
    }
  });
});

describe('tokenVar', () => {
  it('maps a token reference to its CSS variable', () => {
    expect(tokenVar('token:primary')).toBe('var(--color-primary)');
    expect(tokenVar('token:body')).toBe('var(--font-body)');
    expect(tokenVar('token:space-10')).toBe('var(--space-10)');
    expect(tokenVar('token:radius-lg')).toBe('var(--radius-lg)');
  });

  it('returns null for values that are not token references', () => {
    expect(tokenVar('#1d4ed8')).toBeNull();
  });
});
