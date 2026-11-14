import { describe, expect, it } from 'vitest';

import { formatSize } from './formatSize';

describe('formatSize', () => {
  it('writes kilobytes and megabytes in the language of the studio', () => {
    expect(formatSize(850_000, 'bg')).toBe('850 kB');
    expect(formatSize(1_450_000, 'bg')).toBe('1,5 MB');
    expect(formatSize(1_450_000, 'en')).toBe('1.5 MB');
    expect(formatSize(23_400_000, 'en')).toBe('23 MB');
    expect(formatSize(40, 'en')).toBe('0.1 kB');
    expect(formatSize(0, 'en')).toBe('0 kB');
  });
});
