import { describe, expect, it } from 'vitest';

import { applySiteOp, applySiteOps, siteOperationSchema } from './siteOperations.js';
import { defaultTokens } from './tokens.js';

describe('applySiteOp (updateTokens)', () => {
  it('changes only the tokens in the patch and returns the operation that undoes it', () => {
    const { tokens, inverse } = applySiteOp(defaultTokens, {
      type: 'updateTokens',
      patch: { colors: { primary: '#0f5132' }, fonts: { heading: 'pt-serif' } },
    });
    expect(tokens.colors).toEqual({ ...defaultTokens.colors, primary: '#0f5132' });
    expect(tokens.fonts).toEqual({ heading: 'pt-serif', body: 'system-sans' });
    expect(tokens.spacing).toEqual(defaultTokens.spacing);
    expect(inverse).toEqual({
      type: 'updateTokens',
      patch: { colors: { primary: '#1d4ed8' }, fonts: { heading: 'system-sans' } },
    });
    expect(applySiteOp(tokens, inverse).tokens).toEqual(defaultTokens);
  });

  it('never changes the tokens it was given', () => {
    const before = JSON.stringify(defaultTokens);
    applySiteOp(defaultTokens, { type: 'updateTokens', patch: { radii: { sm: 0, md: 0, lg: 0 } } });
    expect(JSON.stringify(defaultTokens)).toBe(before);
  });

  it('refuses values that tokens may not have', () => {
    expect(() =>
      applySiteOp(defaultTokens, { type: 'updateTokens', patch: { colors: { primary: 'red' } } }),
    ).toThrow();
    expect(() =>
      applySiteOp(defaultTokens, { type: 'updateTokens', patch: { spacing: { unit: 5 } } }),
    ).toThrow();
    expect(
      siteOperationSchema.safeParse({ type: 'updateTokens', patch: { shadows: {} } }).success,
    ).toBe(false);
  });

  it('applies a batch, and its inverses undo the whole batch', () => {
    const { tokens, inverses } = applySiteOps(defaultTokens, [
      { type: 'updateTokens', patch: { colors: { text: '#000000' } } },
      { type: 'updateTokens', patch: { colors: { text: '#111111', background: '#fafafa' } } },
      { type: 'updateTokens', patch: { spacing: { unit: 0.3 } } },
    ]);
    expect(tokens.colors.text).toBe('#111111');
    expect(applySiteOps(tokens, inverses).tokens).toEqual(defaultTokens);
  });
});
