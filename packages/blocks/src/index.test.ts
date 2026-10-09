import { describe, expect, it } from 'vitest';

import { blocksPackageName } from './index.js';

describe('blocksPackageName', () => {
  it('returns the package name', () => {
    expect(blocksPackageName()).toBe('@ssb/blocks');
  });
});
