import { describe, expect, it } from 'vitest';

import { agentPackageName } from './index.js';

describe('agentPackageName', () => {
  it('returns the package name', () => {
    expect(agentPackageName()).toBe('@ssb/agent');
  });
});
