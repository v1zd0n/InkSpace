import { describe, expect, it } from 'vitest';

import { contentPackageName } from './index.js';

describe('contentPackageName', () => {
  it('returns the package name', () => {
    expect(contentPackageName()).toBe('@ssb/content');
  });
});
