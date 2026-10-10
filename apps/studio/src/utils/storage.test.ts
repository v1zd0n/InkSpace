import { afterEach, describe, expect, it, vi } from 'vitest';

import { readStorage, safeLocalStorage, writeStorage } from './storage';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('safeLocalStorage', () => {
  it('returns localStorage when it is available', () => {
    expect(safeLocalStorage()).toBe(window.localStorage);
  });

  it('returns null when the browser blocks storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    expect(safeLocalStorage()).toBeNull();
  });
});

describe('readStorage and writeStorage', () => {
  it('round-trips a value', () => {
    writeStorage(window.localStorage, 'key', 'value');
    expect(readStorage(window.localStorage, 'key')).toBe('value');
  });

  it('return null and ignore writes without storage', () => {
    expect(readStorage(null, 'key')).toBeNull();
    expect(() => writeStorage(null, 'key', 'value')).not.toThrow();
  });

  it('do not throw when storage fails', () => {
    const broken = {
      getItem: () => {
        throw new Error('broken');
      },
      setItem: () => {
        throw new Error('full');
      },
    };
    expect(readStorage(broken, 'key')).toBeNull();
    expect(() => writeStorage(broken, 'key', 'value')).not.toThrow();
  });
});
