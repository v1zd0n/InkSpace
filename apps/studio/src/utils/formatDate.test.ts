import { describe, expect, it } from 'vitest';

import { formatDate, formatDateTime } from './formatDate';

describe('formatDate', () => {
  it('writes the date in words in the UI language', () => {
    expect(formatDate('2026-10-08T12:00:00.000Z', 'bg')).toBe('8 октомври 2026 г.');
    expect(formatDate('2026-10-08T12:00:00.000Z', 'en')).toBe('8 October 2026');
  });
});

describe('formatDateTime', () => {
  // Some systems put a narrow no-break space between the parts; it reads the same.
  const spaced = (text: string) => text.replace(/\s/g, ' ');

  it('adds the time in the time zone it is read in', () => {
    const at = '2027-03-01T08:00:00.000Z';
    expect(spaced(formatDateTime(at, 'bg', 'Europe/Sofia'))).toBe('1 март 2027 г. в 10:00');
    expect(spaced(formatDateTime(at, 'en', 'Europe/London'))).toBe('1 March 2027 at 08:00');
  });
});
