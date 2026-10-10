import { describe, expect, it } from 'vitest';

import { fixtures } from '../fixtures/index.js';
import { pageSchema } from './page.js';
import { allBlockIds, outline, walk } from './tree.js';

describe('fixture pages', () => {
  it('are five valid pages', () => {
    expect(Object.keys(fixtures)).toEqual([
      'empty',
      'blogHome',
      'portfolio',
      'smallBusiness',
      'edgeCases',
    ]);
    for (const [name, page] of Object.entries(fixtures)) {
      const result = pageSchema.safeParse(page);
      expect(result.success, `${name}: ${result.error?.message ?? ''}`).toBe(true);
    }
  });

  it('use every block id only once', () => {
    for (const [name, page] of Object.entries(fixtures)) {
      const ids = allBlockIds(page.root);
      expect(new Set(ids).size, name).toBe(ids.length);
    }
  });

  it('can be summarised', () => {
    for (const page of Object.values(fixtures)) {
      expect(outline(page).split('\n')[0]).toContain(page.title);
    }
  });

  it('include the edge cases the plan asks for', () => {
    const page = fixtures.edgeCases;
    let depth = 0;
    let longest = 0;
    walk(page.root, (block, info) => {
      depth = Math.max(depth, info.depth);
      if (typeof block.props.text === 'string')
        longest = Math.max(longest, block.props.text.length);
    });
    const json = JSON.stringify(page);
    expect(depth).toBeGreaterThanOrEqual(8);
    expect(longest).toBeGreaterThan(2000);
    expect(json).toMatch(/\p{Extended_Pictographic}/u);
    expect(json).toContain('<script>');
  });
});
