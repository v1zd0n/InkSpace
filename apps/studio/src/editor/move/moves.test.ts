import { registry } from '@ssb/blocks';
import { applyOp, findBlock } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import {
  currentPlace,
  moveOperation,
  moveProblem,
  placeFor,
  stepPlace,
  validPlaces,
  zoneAt,
} from './moves';

// Blog page: hero (title, intro, photo, cta), latest (title, row: post-1…3), footer (mail).
const page = fixtures.blogHome;
const problem = (id: string, parentId: string, index: number) =>
  moveProblem(page, registry, id, { parentId, index });

describe('zoneAt', () => {
  it('splits a block that can hold the dragged one into before, inside and after', () => {
    expect(zoneAt(5, 100, true)).toBe('before');
    expect(zoneAt(50, 100, true)).toBe('inside');
    expect(zoneAt(90, 100, true)).toBe('after');
  });

  it('splits other blocks in half', () => {
    expect(zoneAt(40, 100, false)).toBe('before');
    expect(zoneAt(60, 100, false)).toBe('after');
    expect(zoneAt(0, 0, false)).toBe('after');
  });
});

describe('placeFor', () => {
  it('puts a block before or after another one, counting without the moved block', () => {
    expect(placeFor(page, 'hero-cta', 'hero-title', 'before')).toEqual({
      parentId: 'hero',
      index: 0,
    });
    expect(placeFor(page, 'hero-title', 'hero-photo', 'after')).toEqual({
      parentId: 'hero',
      index: 2,
    });
  });

  it('puts a block at the end of another one', () => {
    expect(placeFor(page, 'hero-cta', 'latest', 'inside')).toEqual({
      parentId: 'latest',
      index: 2,
    });
    expect(placeFor(page, 'hero-title', 'hero', 'inside')).toEqual({ parentId: 'hero', index: 3 });
  });

  it('has no place on the block itself or next to the page', () => {
    expect(placeFor(page, 'hero', 'hero', 'after')).toBeNull();
    expect(placeFor(page, 'hero', page.root.id, 'before')).toBeNull();
    expect(placeFor(page, page.root.id, 'hero', 'before')).toBeNull();
  });
});

describe('moveProblem: invalid targets', () => {
  it('refuses a column outside columns and names where it may go', () => {
    expect(problem('post-1', 'latest', 0)).toEqual({
      code: 'not-allowed',
      type: 'column',
      parentType: 'section',
      allowedParents: ['columns'],
    });
  });

  it('refuses a footer inside a section and a heading inside a heading', () => {
    expect(problem('footer', 'hero', 0)).toMatchObject({ code: 'not-allowed', type: 'footer' });
    expect(problem('hero-title', 'latest-title', 0)).toMatchObject({
      code: 'not-allowed',
      parentType: 'heading',
    });
  });

  it('refuses a block inside itself or one of its own children', () => {
    expect(problem('hero', 'hero', 0)).toEqual({ code: 'inside-itself' });
    expect(problem('latest', 'post-1', 0)).toEqual({ code: 'inside-itself' });
  });

  it('says when the place is where the block already is', () => {
    expect(problem('hero-title', 'hero', 0)).toEqual({ code: 'same-place' });
  });

  it('refuses to move the page itself, and places that do not exist', () => {
    expect(problem(page.root.id, 'hero', 0)).toEqual({ code: 'cannot-move' });
    expect(problem('hero-title', 'nowhere', 0)).toEqual({ code: 'cannot-move' });
    expect(problem('hero-title', 'latest', 9)).toEqual({ code: 'cannot-move' });
  });

  it('accepts valid places, and the move operation gets the block there', () => {
    expect(problem('hero-cta', 'footer', 1)).toBeNull();
    const moved = applyOp(page, moveOperation('hero-cta', { parentId: 'footer', index: 1 })).page;
    expect(currentPlace(moved, 'hero-cta')).toEqual({ parentId: 'footer', index: 1 });
    expect(findBlock(moved, 'footer')?.block.children.map((child) => child.id)).toEqual([
      'footer-mail',
      'hero-cta',
    ]);
  });
});

describe('stepPlace (Alt + arrows)', () => {
  it('moves up and down among the siblings, and stops at the ends', () => {
    expect(stepPlace(page, 'hero-intro', 'up')).toEqual({ parentId: 'hero', index: 0 });
    expect(stepPlace(page, 'hero-intro', 'down')).toEqual({ parentId: 'hero', index: 2 });
    expect(stepPlace(page, 'hero-title', 'up')).toBeNull();
    expect(stepPlace(page, 'hero-cta', 'down')).toBeNull();
  });

  it('moves out to just after the parent and in to the end of the previous sibling', () => {
    expect(stepPlace(page, 'post-1-title', 'out')).toEqual({ parentId: 'latest-row', index: 1 });
    expect(stepPlace(page, 'post-2', 'in')).toEqual({ parentId: 'post-1', index: 3 });
    expect(stepPlace(page, 'hero', 'out')).toBeNull();
    expect(stepPlace(page, 'hero-title', 'in')).toBeNull();
  });

  it('leaves the check to moveProblem: a heading cannot go straight into columns', () => {
    const out = stepPlace(page, 'post-1-title', 'out')!;
    expect(moveProblem(page, registry, 'post-1-title', out)).toMatchObject({
      code: 'not-allowed',
      parentType: 'columns',
    });
  });
});

describe('validPlaces', () => {
  it('lists every container that accepts the block, in page order, without its own place', () => {
    const groups = validPlaces(page, registry, 'hero-cta');
    expect(groups.map((group) => group.container.id)).toEqual([
      'hero',
      'latest',
      'post-1',
      'post-2',
      'post-3',
      'footer',
    ]);
    // hero has title, intro and photo besides the button, which is last already.
    expect(groups[0]?.places.map(({ place }) => place.index)).toEqual([0, 1, 2]);
    expect(groups[0]?.places.map(({ after }) => after?.id ?? null)).toEqual([
      null,
      'hero-title',
      'hero-intro',
    ]);
  });

  it('only offers columns rows to a column, and never its own children', () => {
    expect(validPlaces(page, registry, 'post-1').map((group) => group.container.id)).toEqual([
      'latest-row',
    ]);
    const forSection = validPlaces(page, registry, 'latest');
    expect(forSection.map((group) => group.container.id)).toEqual([page.root.id]);
  });

  it('has no places for the page itself', () => {
    expect(validPlaces(page, registry, page.root.id)).toEqual([]);
  });
});
