import { describe, expect, it } from 'vitest';

import { a11yPackageName } from './index.js';

describe('a11yPackageName', () => {
  it('returns the package name', () => {
    expect(a11yPackageName()).toBe('@ssb/a11y');
  });
});
