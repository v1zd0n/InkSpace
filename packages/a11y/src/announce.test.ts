import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { announce, announceDelay, prepareAnnouncer } from './announce.js';

const region = (politeness: 'polite' | 'assertive') =>
  document.getElementById(`ssb-live-${politeness}`);

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.useRealTimers();
});

describe('announce', () => {
  it('says the message through a hidden polite live region', () => {
    announce('Избрано: Заглавие');
    expect(region('polite')?.textContent).toBe('');

    vi.advanceTimersByTime(announceDelay);

    const polite = region('polite');
    expect(polite?.textContent).toBe('Избрано: Заглавие');
    expect(polite?.getAttribute('aria-live')).toBe('polite');
    expect(polite?.getAttribute('aria-atomic')).toBe('true');
    expect(polite?.style.position).toBe('absolute');
  });

  it('creates each live region only once', () => {
    announce('Едно');
    announce('Две');
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
  });

  it('announces the same message again when it repeats', () => {
    announce('Записано');
    vi.advanceTimersByTime(announceDelay);
    announce('Записано');

    // Emptied first, so screen readers notice the change.
    expect(region('polite')?.textContent).toBe('');
    vi.advanceTimersByTime(announceDelay);
    expect(region('polite')?.textContent).toBe('Записано');
  });

  it('keeps only the latest of quick messages', () => {
    announce('Първо');
    announce('Второ');
    vi.advanceTimersByTime(announceDelay);
    expect(region('polite')?.textContent).toBe('Второ');
  });

  it('uses a separate assertive region for urgent messages', () => {
    announce('Няма връзка', { politeness: 'assertive' });
    vi.advanceTimersByTime(announceDelay);
    expect(region('assertive')?.textContent).toBe('Няма връзка');
    expect(region('assertive')?.getAttribute('aria-live')).toBe('assertive');
  });
});

describe('prepareAnnouncer', () => {
  it('adds both live regions ahead of time, so the first message is not missed', () => {
    prepareAnnouncer();
    expect(region('polite')).not.toBeNull();
    expect(region('assertive')).not.toBeNull();
  });
});
