import { describe, expect, it } from 'vitest';

import { runtimePackageName } from './index.js';

describe('runtimePackageName', () => {
  it('returns the package name', () => {
    expect(runtimePackageName()).toBe('@ssb/runtime');
  });
});
