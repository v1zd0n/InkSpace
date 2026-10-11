import { defaultTokens } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { type LoadedEditorPage, selectCanRedo, selectCanUndo, useEditorStore } from './editorStore';

const store = useEditorStore;

const loaded = (projectId = 'demo-blog'): LoadedEditorPage => ({
  projectId,
  site: {
    settings: { name: 'Моят блог', language: 'bg' },
    tokens: defaultTokens,
    pages: [{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }],
  },
  page: fixtures.blogHome,
  version: 3,
});

const entry = { scope: 'page', ops: [], inverses: [], label: 'x' } as const;

describe('editor store', () => {
  it('starts with no project, the desktop view and an empty history', () => {
    expect(store.getState()).toMatchObject({
      projectId: null,
      site: null,
      page: null,
      selectedBlockId: null,
      device: 'desktop',
      history: { past: [], future: [] },
    });
  });

  it('starts fresh when another project is opened', () => {
    store.getState().loadPage(loaded());
    store.getState().selectBlock('hero-title');

    store.getState().openProject('demo-portfolio');

    expect(store.getState()).toMatchObject({
      projectId: 'demo-portfolio',
      page: null,
      site: null,
      selectedBlockId: null,
    });
  });

  it('keeps the loaded page when its own project is opened again', () => {
    store.getState().loadPage(loaded());
    store.getState().selectBlock('hero-title');

    store.getState().openProject('demo-blog');

    expect(store.getState().page?.id).toBe('blog-home');
    expect(store.getState().selectedBlockId).toBe('hero-title');
  });

  it('loading a page sets the site and version and clears the selection and the history', () => {
    store.setState({ selectedBlockId: 'old', history: { past: [entry], future: [] } });

    store.getState().loadPage(loaded());

    expect(store.getState()).toMatchObject({
      projectId: 'demo-blog',
      pageVersion: 3,
      selectedBlockId: null,
      history: { past: [], future: [] },
    });
    expect(store.getState().site?.settings.name).toBe('Моят блог');
  });

  it('closing the project keeps the chosen device', () => {
    store.getState().loadPage(loaded());
    store.getState().setDevice('phone');

    store.getState().closeProject();

    expect(store.getState()).toMatchObject({ projectId: null, page: null, device: 'phone' });
  });

  it('changes the page only through operations, one undo step per call', () => {
    store.getState().loadPage(loaded());
    store.getState().selectBlock('latest');

    store.getState().apply(
      [
        { type: 'updateProps', id: 'hero-title', patch: { text: 'Ново заглавие' } },
        { type: 'remove', id: 'latest' },
      ],
      'две промени',
    );

    const { page, history, selectedBlockId } = store.getState();
    expect(JSON.stringify(page)).toContain('Ново заглавие');
    expect(page?.root.children.map((block) => block.id)).toEqual(['hero', 'footer']);
    expect(history.past).toHaveLength(1);
    expect(history.past[0]?.label).toBe('две промени');
    expect(history.past[0]?.inverses.map((op) => op.type)).toEqual(['insert', 'updateProps']);
    // The selected block is gone, so nothing is selected.
    expect(selectedBlockId).toBeNull();
  });

  it('changes nothing when an operation does not fit', () => {
    store.getState().loadPage(loaded());
    const before = store.getState().page;

    expect(() => store.getState().apply([{ type: 'remove', id: 'missing' }], 'x')).toThrow();
    expect(store.getState().page).toBe(before);
    expect(store.getState().history.past).toHaveLength(0);
  });

  it('remembers the block under the pointer', () => {
    store.getState().hoverBlock('hero-photo');
    expect(store.getState().hoveredBlockId).toBe('hero-photo');
  });

  it('reports whether undo and redo are possible', () => {
    expect(selectCanUndo(store.getState())).toBe(false);
    expect(selectCanRedo(store.getState())).toBe(false);

    store.setState({ history: { past: [entry], future: [entry] } });

    expect(selectCanUndo(store.getState())).toBe(true);
    expect(selectCanRedo(store.getState())).toBe(true);
  });
});
