import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { createBlock } from './block.js';
import { breakpoints } from './breakpoints.js';
import { applyOp, type Operation } from './operations.js';
import type { Page } from './page.js';
import { fontSizes } from './style.js';
import { testPage } from './testPage.js';
import { allBlockIds, findBlock } from './tree.js';

/** Random numbers that become one valid operation for whatever the page looks like at that moment. */
const seedArbitrary = fc.record({
  kind: fc.integer({ min: 0, max: 5 }),
  a: fc.nat(),
  b: fc.nat(),
  c: fc.nat(),
  text: fc.string({ maxLength: 20 }),
});
type Seed = typeof seedArbitrary extends fc.Arbitrary<infer T> ? T : never;

function pick<T>(items: readonly T[], n: number): T {
  const item = items[n % items.length];
  if (item === undefined) throw new Error('pick() needs a non-empty list');
  return item;
}

let counter = 0;

function operationFor(page: Page, seed: Seed): Operation | null {
  const ids = allBlockIds(page.root);
  const nonRoot = ids.filter((id) => id !== page.root.id);
  const target = pick(ids, seed.a);

  switch (seed.kind) {
    case 0: {
      const parent = findBlock(page, target)?.block;
      if (!parent) return null;
      const block = createBlock('text', { id: `new-${counter++}`, props: { text: seed.text } });
      return {
        type: 'insert',
        parentId: target,
        index: seed.b % (parent.children.length + 1),
        block,
      };
    }
    case 1:
      return nonRoot.length ? { type: 'remove', id: pick(nonRoot, seed.a) } : null;
    case 2: {
      if (!nonRoot.length) return null;
      const id = pick(nonRoot, seed.a);
      const insideMoved = new Set(allBlockIds(findBlock(page, id)?.block ?? page.root));
      const parents = ids.filter((candidate) => !insideMoved.has(candidate));
      const newParentId = pick(parents, seed.b);
      const location = findBlock(page, newParentId);
      const sameParent = findBlock(page, id)?.parent?.id === newParentId;
      const room = (location?.block.children.length ?? 0) - (sameParent ? 1 : 0);
      return { type: 'move', id, newParentId, index: seed.c % (room + 1) };
    }
    case 3:
      return {
        type: 'updateProps',
        id: target,
        patch: seed.b % 3 === 0 ? { text: null } : { text: seed.text, [`k${seed.c % 3}`]: seed.b },
      };
    case 4:
      return {
        type: 'updateStyle',
        id: target,
        breakpoint: pick(breakpoints, seed.b),
        patch:
          seed.c % 3 === 0
            ? { fontSize: null, hidden: null }
            : { fontSize: pick(fontSizes, seed.c), hidden: seed.b % 2 === 0 },
      };
    default:
      return {
        type: 'updateMeta',
        id: target,
        patch: seed.b % 2 === 0 ? { name: null } : { name: `Блок ${seed.c % 10}` },
      };
  }
}

describe('operations (property test)', () => {
  it('undoing random operations in reverse order gives back the starting page', () => {
    const start = testPage();

    fc.assert(
      fc.property(fc.array(seedArbitrary, { minLength: 1, maxLength: 100 }), (seeds) => {
        let page = start;
        const inverses: Operation[] = [];
        for (const seed of seeds) {
          const op = operationFor(page, seed);
          if (!op) continue;
          const result = applyOp(page, op);
          page = result.page;
          inverses.push(result.inverse);
        }
        for (const inverse of inverses.reverse()) page = applyOp(page, inverse).page;
        expect(page).toEqual(start);
      }),
      { numRuns: 100 },
    );
  });
});
