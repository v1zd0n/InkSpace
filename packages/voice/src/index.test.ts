import { describe, expect, it } from 'vitest';

import { voicePackageName } from './index.js';

describe('voicePackageName', () => {
  it('returns the package name', () => {
    expect(voicePackageName()).toBe('@ssb/voice');
  });
});
