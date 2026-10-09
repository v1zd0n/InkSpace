import { describe, expect, it } from 'vitest';

import { buildPackageName } from './index.js';

describe('buildPackageName', () => {
  it('returns the package name', () => {
    expect(buildPackageName()).toBe('@ssb/build');
  });
});
