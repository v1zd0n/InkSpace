import { describe, expect, it } from 'vitest';

import { areas, logArgs } from './ai-evidence.mjs';

describe('areas', () => {
  it('covers every part of the code once', () => {
    const paths = Object.values(areas).flat();
    expect(new Set(paths).size).toBe(paths.length);
    for (const part of ['apps/studio', 'packages', 'services/api', 'services/agent']) {
      expect(paths).toContain(part);
    }
  });
});

describe('logArgs', () => {
  it('lists the commits of the paths without merges, one line each', () => {
    expect(logArgs(['services/api'], 'main')).toEqual([
      'log',
      'main',
      '--no-merges',
      '--date=short',
      '--format=%h %ad %an %s',
      '--',
      'services/api',
    ]);
  });
});
