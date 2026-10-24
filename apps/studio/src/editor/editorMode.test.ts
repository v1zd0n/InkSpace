import { describe, expect, it } from 'vitest';

import { modeFromSearch } from './editorMode';

describe('the mode of the editor', () => {
  it('comes from the address, and is the blocks for anything it does not know', () => {
    expect(modeFromSearch('sketch')).toBe('sketch');
    expect(modeFromSearch('blocks')).toBe('blocks');
    expect(modeFromSearch(null)).toBe('blocks');
    expect(modeFromSearch('SKETCH')).toBe('blocks');
    expect(modeFromSearch('<script>')).toBe('blocks');
  });
});
