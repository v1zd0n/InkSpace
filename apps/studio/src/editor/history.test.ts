import {
  allBlockIds,
  breakpoints,
  createBlock,
  defaultTokens,
  findBlock,
  fontSizes,
  type Operation,
  type Page,
} from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { groupWindowMs, useEditorStore } from './editorStore';

const store = () => useEditorStore.getState();
const textOf = (id: string) => findBlock(store().page!, id)?.block.props.text;
const typeInto = (id: string, text: string, group = `props:${id}:text`) =>
  store().apply([{ type: 'updateProps', id, patch: { text } }], 'писане', { group });

function load(page: Page = fixtures.blogHome) {
  store().loadPage({
    projectId: 'demo-blog',
    site: {
      settings: { name: 'Моят блог', language: 'bg' },
      tokens: defaultTokens,
      pages: [{ id: page.id, slug: '', title: page.title }],
    },
    page,
    version: 1,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-10T10:00:00Z'));
  load();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('undo and redo', () => {
  it('undoes and redoes one step and returns it for the announcement', () => {
    typeInto('hero-title', 'Ново заглавие');
    const undone = store().undo();
    expect(undone?.label).toBe('писане');
    expect(textOf('hero-title')).toBe('Блогът на Мария');
    expect(store().history).toMatchObject({ past: [], future: [{ label: 'писане' }] });

    expect(store().redo()?.label).toBe('писане');
    expect(textOf('hero-title')).toBe('Ново заглавие');
    expect(store().history.future).toEqual([]);
  });

  it('returns null when there is nothing to undo or redo', () => {
    expect(store().undo()).toBeNull();
    expect(store().redo()).toBeNull();
  });

  it('makes letters typed into one field within a moment one step', () => {
    typeInto('hero-title', 'Б');
    vi.advanceTimersByTime(300);
    typeInto('hero-title', 'Бл');
    vi.advanceTimersByTime(300);
    typeInto('hero-title', 'Бло');
    expect(store().history.past).toHaveLength(1);

    store().undo();
    expect(textOf('hero-title')).toBe('Блогът на Мария');
  });

  it('starts a new step after a pause, in another field, and after an undo', () => {
    typeInto('hero-title', 'А');
    vi.advanceTimersByTime(groupWindowMs + 1);
    typeInto('hero-title', 'АБ');
    expect(store().history.past).toHaveLength(2);

    typeInto('hero-intro', 'Друго');
    expect(store().history.past).toHaveLength(3);

    store().undo();
    typeInto('hero-intro', 'Пак');
    expect(store().history.past).toHaveLength(3);
    expect(store().history.past.at(-1)?.ops).toHaveLength(1);
  });

  it('never groups changes without a group, such as moves', () => {
    const move: Operation = { type: 'move', id: 'hero-intro', newParentId: 'hero', index: 0 };
    store().apply([move], 'преместване');
    store().apply([{ ...move, id: 'hero-title' }], 'преместване');
    expect(store().history.past).toHaveLength(2);
  });

  it('drops the selection of a block that undo takes away', () => {
    const block = createBlock('text', { id: 'fresh', props: { text: 'Нов' } });
    store().apply([{ type: 'insert', parentId: 'hero', index: 0, block }], 'добавяне');
    store().selectBlock('fresh');
    store().undo();
    expect(store().selectedBlockId).toBeNull();
  });
});

describe('site steps (design tokens)', () => {
  const primary = (hex: string) =>
    store().applySite(
      [{ type: 'updateTokens', patch: { colors: { primary: hex } } }],
      'основен цвят',
      {
        group: 'tokens:colors.primary',
      },
    );

  it('undoes and redoes token changes like page changes', () => {
    primary('#123456');
    expect(store().site?.tokens.colors.primary).toBe('#123456');
    expect(store().undo()?.scope).toBe('site');
    expect(store().site?.tokens.colors.primary).toBe('#1d4ed8');
    store().redo();
    expect(store().site?.tokens.colors.primary).toBe('#123456');
    expect(store().sitePending).toHaveLength(3);
    expect(store().pending).toHaveLength(0);
  });

  it('makes one step of a colour dragged in the picker', () => {
    primary('#111111');
    primary('#222222');
    primary('#333333');
    expect(store().history.past).toHaveLength(1);
    store().undo();
    expect(store().site?.tokens.colors.primary).toBe('#1d4ed8');
  });

  it('keeps page and site steps apart in one history, in the order they were made', () => {
    primary('#123456');
    typeInto('hero-title', 'Ново');
    expect(store().history.past.map((step) => step.scope)).toEqual(['site', 'page']);
    store().undo();
    expect(textOf('hero-title')).toBe('Блогът на Мария');
    expect(store().site?.tokens.colors.primary).toBe('#123456');
  });

  it('keeps unsaved site changes when another page of the project opens', () => {
    primary('#123456');
    load();
    expect(store().site?.tokens.colors.primary).toBe('#123456');
    expect(store().sitePending).toHaveLength(1);
    store().markSiteSaved(1, 9);
    expect(store().siteVersion).toBe(9);
    expect(store().sitePending).toEqual([]);
  });
});

describe('unsaved operations', () => {
  it('keeps every applied operation, also from undo and redo, until it is saved', () => {
    typeInto('hero-title', 'Ново');
    store().undo();
    store().redo();
    expect(store().pending.map((op) => op.type)).toEqual([
      'updateProps',
      'updateProps',
      'updateProps',
    ]);
    expect(store().pending[1]).toEqual({
      type: 'updateProps',
      id: 'hero-title',
      patch: { text: 'Блогът на Мария' },
    });

    store().markSaved(2, 7);
    expect(store().pending).toHaveLength(1);
    expect(store().pageVersion).toBe(7);
  });

  it('restores operations kept from earlier without an undo step', () => {
    store().restorePending([{ type: 'updateProps', id: 'hero-title', patch: { text: 'Офлайн' } }]);
    expect(textOf('hero-title')).toBe('Офлайн');
    expect(store().pending).toHaveLength(1);
    expect(store().history.past).toHaveLength(0);
  });

  it('starts with nothing unsaved when a page is loaded', () => {
    typeInto('hero-title', 'Ново');
    load();
    expect(store().pending).toEqual([]);
  });
});

// Random operations, as the editor makes them: some typed into one field (grouped), others not.
const seedArbitrary = fc.record({
  kind: fc.integer({ min: 0, max: 5 }),
  a: fc.nat(),
  b: fc.nat(),
  c: fc.nat(),
  text: fc.string({ maxLength: 12 }),
  pause: fc.integer({ min: 0, max: 3000 }),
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
      const block = createBlock('text', { id: `random-${counter++}`, props: { text: seed.text } });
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
      const inside = new Set(allBlockIds(findBlock(page, id)?.block ?? page.root));
      const parentId = pick(
        ids.filter((candidate) => !inside.has(candidate)),
        seed.b,
      );
      const sameParent = findBlock(page, id)?.parent?.id === parentId;
      const room = (findBlock(page, parentId)?.block.children.length ?? 0) - (sameParent ? 1 : 0);
      return { type: 'move', id, newParentId: parentId, index: seed.c % (room + 1) };
    }
    case 3:
      return { type: 'updateProps', id: target, patch: { text: seed.text } };
    case 4:
      return {
        type: 'updateStyle',
        id: target,
        breakpoint: pick(breakpoints, seed.b),
        patch: seed.c % 3 === 0 ? { fontSize: null } : { fontSize: pick(fontSizes, seed.c) },
      };
    default:
      return {
        type: 'updateMeta',
        id: target,
        patch: seed.b % 2 === 0 ? { name: null } : { name: `Блок ${seed.c % 10}` },
      };
  }
}

describe('history (property test)', () => {
  it('undoing everything gives back the page, and redoing everything the edited page', () => {
    fc.assert(
      fc.property(fc.array(seedArbitrary, { minLength: 1, maxLength: 60 }), (seeds) => {
        load();
        const start = store().page;
        for (const seed of seeds) {
          vi.advanceTimersByTime(seed.pause);
          const op = operationFor(store().page!, seed);
          if (!op) continue;
          // Text and style changes are grouped per block and field, like typing in the panel.
          const group =
            op.type === 'updateProps' || op.type === 'updateStyle'
              ? `${op.type}:${op.id}`
              : undefined;
          store().apply([op], 'случайна промяна', { group });
        }
        const edited = store().page;

        while (store().undo()) {
          // Undo everything.
        }
        expect(store().page).toEqual(start);
        while (store().redo()) {
          // Redo everything.
        }
        expect(store().page).toEqual(edited);
      }),
      { numRuns: 100 },
    );
  });
});
