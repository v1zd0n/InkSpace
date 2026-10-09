import { describe, expect, it } from 'vitest';

import { deployPackageName } from './index.js';

describe('deployPackageName', () => {
  it('returns the package name', () => {
    expect(deployPackageName()).toBe('@ssb/deploy');
  });
});
