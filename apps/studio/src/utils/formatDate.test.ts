import { describe, expect, it } from 'vitest';

import { formatDate } from './formatDate';

describe('formatDate', () => {
  it('writes the date in words in the UI language', () => {
    expect(formatDate('2026-10-08T12:00:00.000Z', 'bg')).toBe('8 октомври 2026 г.');
    expect(formatDate('2026-10-08T12:00:00.000Z', 'en')).toBe('8 October 2026');
  });
});
