import { describe, expect, it } from 'vitest';

import { schemaPackageName } from './index.js';

describe('schemaPackageName', () => {
  it('returns the package name', () => {
    expect(schemaPackageName()).toBe('@ssb/schema');
  });
});
