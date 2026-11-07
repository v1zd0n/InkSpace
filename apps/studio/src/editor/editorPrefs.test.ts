import { describe, expect, it } from 'vitest';

import { defaultPrefs, readPrefs, sizePercent } from './editorPrefs';

describe('the preferences of the editor', () => {
  it('start small, painting, with the hints of the tools', () => {
    expect(readPrefs(null)).toEqual({ size: 'small', start: 'paint', hints: true });
    expect(sizePercent).toEqual({ small: 75, medium: 87.5, large: 100 });
  });

  it('read what this browser kept, and the default for anything missing or broken', () => {
    expect(readPrefs('{"size":"large","start":"blocks","hints":false}')).toEqual({
      size: 'large',
      start: 'blocks',
      hints: false,
    });
    expect(readPrefs('{"size":"huge","start":"code","hints":"yes"}')).toEqual(defaultPrefs);
    expect(readPrefs('{"start":"sketch"}')).toEqual({ ...defaultPrefs, start: 'sketch' });
    expect(readPrefs('not json')).toEqual(defaultPrefs);
  });
});
