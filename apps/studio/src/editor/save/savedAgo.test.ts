import { describe, expect, it } from 'vitest';

import { savedAgo } from './SaveStatus';

describe('savedAgo', () => {
  const now = Date.UTC(2026, 10, 7, 12, 0, 0);

  it('says nothing before the first save, and "now" under a minute', () => {
    expect(savedAgo(null, now, 'bg')).toBeNull();
    expect(savedAgo(now - 20_000, now, 'bg')).toBe('сега');
    expect(savedAgo(now - 20_000, now, 'en')).toBe('now');
  });

  it('counts whole minutes, then hours, then days, in the language of the page', () => {
    expect(savedAgo(now - 2 * 60_000 - 10_000, now, 'bg')).toBe('преди 2 минути');
    expect(savedAgo(now - 2 * 60_000, now, 'en')).toBe('2 minutes ago');
    expect(savedAgo(now - 3 * 3_600_000, now, 'bg')).toBe('преди 3 часа');
    expect(savedAgo(now - 2 * 86_400_000, now, 'en')).toBe('2 days ago');
    // A clock a little ahead does not make it "in a minute".
    expect(savedAgo(now + 5_000, now, 'en')).toBe('now');
  });
});
