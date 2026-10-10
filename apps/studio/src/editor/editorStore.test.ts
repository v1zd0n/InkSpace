import { describe, expect, it } from 'vitest';

import { selectCanRedo, selectCanUndo, useEditorStore } from './editorStore';

const store = useEditorStore;

describe('editor store', () => {
  it('starts with no project, the desktop view and an empty history', () => {
    expect(store.getState()).toMatchObject({
      projectId: null,
      page: null,
      selectedBlockId: null,
      device: 'desktop',
      history: { past: [], future: [] },
    });
  });

  it('starts fresh when another project is opened', () => {
    store.getState().openProject('demo-blog');
    store.getState().loadPage({ id: 'home' });
    store.getState().selectBlock('heading-1');

    store.getState().openProject('demo-portfolio');

    expect(store.getState()).toMatchObject({
      projectId: 'demo-portfolio',
      page: null,
      selectedBlockId: null,
    });
  });

  it('keeps the state when the same project is opened again', () => {
    store.getState().openProject('demo-blog');
    store.getState().selectBlock('heading-1');

    store.getState().openProject('demo-blog');

    expect(store.getState().selectedBlockId).toBe('heading-1');
  });

  it('loading a page clears the selection and the history', () => {
    store.setState({
      selectedBlockId: 'old',
      history: { past: [{ op: 1, inverse: 2 }], future: [] },
    });

    store.getState().loadPage({ id: 'home' });

    expect(store.getState()).toMatchObject({
      page: { id: 'home' },
      selectedBlockId: null,
      history: { past: [], future: [] },
    });
  });

  it('closing the project keeps the chosen device', () => {
    store.getState().openProject('demo-blog');
    store.getState().setDevice('phone');

    store.getState().closeProject();

    expect(store.getState()).toMatchObject({ projectId: null, device: 'phone' });
  });

  it('reports whether undo and redo are possible', () => {
    expect(selectCanUndo(store.getState())).toBe(false);
    expect(selectCanRedo(store.getState())).toBe(false);

    store.setState({ history: { past: [{ op: 1, inverse: 2 }], future: [{ op: 3, inverse: 4 }] } });

    expect(selectCanUndo(store.getState())).toBe(true);
    expect(selectCanRedo(store.getState())).toBe(true);
  });
});
