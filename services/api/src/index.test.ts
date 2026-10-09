import { describe, expect, it } from 'vitest';

import { apiPackageName } from './index.js';

describe('apiPackageName', () => {
  it('returns the package name', () => {
    expect(apiPackageName()).toBe('@ssb/api');
  });
});
