import { describe, expect, it } from 'vitest';

import { realApiTarget } from './realApi';

describe('realApiTarget', () => {
  it('is the local API when VITE_REAL_API is true, on API_PORT or 3000', () => {
    expect(realApiTarget({ VITE_REAL_API: 'true' })).toBe('http://127.0.0.1:3000');
    expect(realApiTarget({ VITE_REAL_API: 'true', API_PORT: '4000' })).toBe(
      'http://127.0.0.1:4000',
    );
  });

  it('is none otherwise, so development keeps the mock API', () => {
    expect(realApiTarget({})).toBeNull();
    expect(realApiTarget({ VITE_REAL_API: '1' })).toBeNull();
  });
});
