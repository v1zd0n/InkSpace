import { describe, expect, it } from 'vitest';

import { sketchPackageName } from './index.js';

describe('sketchPackageName', () => {
  it('returns the package name', () => {
    expect(sketchPackageName()).toBe('@ssb/sketch');
  });
});
