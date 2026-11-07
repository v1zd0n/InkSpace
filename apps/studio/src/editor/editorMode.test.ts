import { describe, expect, it } from 'vitest';

import { modeFromSearch, startMode } from './editorMode';

describe('the mode of the editor', () => {
  it('comes from the address, and is painting – where it starts – for anything it does not know', () => {
    expect(startMode).toBe('paint');
    expect(modeFromSearch('sketch')).toBe('sketch');
    expect(modeFromSearch('blocks')).toBe('blocks');
    expect(modeFromSearch(null)).toBe('paint');
    expect(modeFromSearch('SKETCH')).toBe('paint');
    expect(modeFromSearch('<script>')).toBe('paint');
    // Where people chose to start.
    expect(modeFromSearch(null, 'blocks')).toBe('blocks');
    expect(modeFromSearch('sketch', 'blocks')).toBe('sketch');
  });
});
