import { describe, expect, it } from 'vitest';

import { breakpoints, mediaQueries, previewWidths } from './breakpoints.js';
import { styleSchema } from './style.js';

describe('breakpoints', () => {
  it('go from desktop down to phone', () => {
    expect(breakpoints).toEqual(['base', 'tablet', 'mobile']);
    expect(previewWidths.base).toBeGreaterThan(previewWidths.tablet);
    expect(previewWidths.tablet).toBeGreaterThan(previewWidths.mobile);
  });

  it('have media queries that match their own preview width only', () => {
    const maxWidth = (query: string) => Number(/max-width:\s*(\d+)px/.exec(query)?.[1]);
    expect(maxWidth(mediaQueries.tablet)).toBeGreaterThanOrEqual(previewWidths.tablet);
    expect(maxWidth(mediaQueries.tablet)).toBeLessThan(previewWidths.base);
    expect(maxWidth(mediaQueries.mobile)).toBeGreaterThanOrEqual(previewWidths.mobile);
    expect(maxWidth(mediaQueries.mobile)).toBeLessThan(previewWidths.tablet);
  });
});

describe('styleSchema', () => {
  it('accepts allowed values per breakpoint', () => {
    const style = {
      base: {
        color: 'token:text',
        backgroundColor: '#fdf6e3',
        fontFamily: 'token:heading',
        fontSize: '2xl',
        fontWeight: 'bold',
        textAlign: 'center',
        padding: 'token:space-6',
        gap: 'token:space-4',
        borderRadius: 'token:radius-md',
        maxWidth: 'wide',
        span: 6,
      },
      tablet: { span: 12 },
      mobile: { hidden: true, fontSize: 'lg' },
    };
    expect(styleSchema.parse(style)).toEqual(style);
  });

  it('accepts an empty style', () => {
    expect(styleSchema.parse({})).toEqual({});
  });

  it('rejects properties that are not on the list', () => {
    expect(styleSchema.safeParse({ base: { position: 'fixed' } }).success).toBe(false);
    expect(styleSchema.safeParse({ desktop: { color: '#000000' } }).success).toBe(false);
  });

  it('rejects values that could inject CSS', () => {
    const unsafe = [
      { color: 'red; display: none' },
      { backgroundColor: 'url(javascript:alert(1))' },
      { padding: '10px' },
      { fontFamily: 'Comic Sans' },
    ];
    for (const decl of unsafe) {
      expect(styleSchema.safeParse({ base: decl }).success, JSON.stringify(decl)).toBe(false);
    }
  });

  it('only accepts colour tokens for colours', () => {
    expect(styleSchema.safeParse({ base: { color: 'token:space-4' } }).success).toBe(false);
    expect(styleSchema.safeParse({ base: { padding: 'token:primary' } }).success).toBe(false);
  });

  it('keeps grid spans between 1 and 12', () => {
    expect(styleSchema.safeParse({ base: { span: 0 } }).success).toBe(false);
    expect(styleSchema.safeParse({ base: { span: 13 } }).success).toBe(false);
    expect(styleSchema.safeParse({ base: { span: 2.5 } }).success).toBe(false);
  });
});
