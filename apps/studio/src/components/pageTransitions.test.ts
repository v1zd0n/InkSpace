import { createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { changesPage, withPageTransitions } from './pageTransitions';

describe('changesPage', () => {
  it('is another page for another path', () => {
    expect(changesPage('/projects', '/')).toBe(true);
    expect(changesPage('register', '/login')).toBe(true);
    expect(changesPage('../preview', '/p/demo/sketch')).toBe(true);
    expect(changesPage({ pathname: '/friends' }, '/profile')).toBe(true);
  });

  it('is the same page for a query, a part of the page, the same path or the history', () => {
    expect(changesPage('?mode=paint', '/p/demo/edit')).toBe(false);
    expect(changesPage('#chapter-faq', '/')).toBe(false);
    expect(changesPage('/projects', '/projects')).toBe(false);
    expect(changesPage({ search: '?room=1' }, '/p/demo/edit')).toBe(false);
    expect(changesPage(-1, '/projects')).toBe(false);
    expect(changesPage(null, '/projects')).toBe(false);
    expect(changesPage('', '/projects')).toBe(false);
  });
});

/** A router of three pages, for the transitions to wrap. */
function threePages() {
  return createMemoryRouter(
    [
      { path: '/', element: null },
      { path: '/login', element: null },
      { path: '/projects', element: null },
    ],
    { initialEntries: ['/'] },
  );
}

/** A document whose browser can (or cannot) play view transitions, with a motion setting. */
function fakeDocument({ transitions = true, reduced = false } = {}) {
  const root = document.createElement('html');
  if (reduced) root.dataset.motion = 'reduced';
  return {
    documentElement: root,
    defaultView: { matchMedia: () => ({ matches: false }) },
    startViewTransition: transitions ? vi.fn() : undefined,
  } as unknown as Document;
}

describe('withPageTransitions', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks for the transition on a move to another page, not for a query', async () => {
    const router = threePages();
    const navigate = vi.spyOn(router, 'navigate');
    withPageTransitions(router, fakeDocument());

    await router.navigate('/login');
    expect(navigate).toHaveBeenLastCalledWith('/login', { viewTransition: true });
    // A link that says nothing about it passes `viewTransition: undefined`.
    await router.navigate('/projects', { viewTransition: undefined });
    expect(navigate).toHaveBeenLastCalledWith('/projects', { viewTransition: true });
    await router.navigate('?next=1');
    expect(navigate).toHaveBeenLastCalledWith('?next=1', undefined);
    await router.navigate(-1);
    expect(navigate).toHaveBeenLastCalledWith(-1);
  });

  it('keeps a transition turned off on purpose, and asks for one when a form is sent', async () => {
    const router = threePages();
    const navigate = vi.spyOn(router, 'navigate');
    withPageTransitions(router, fakeDocument());

    await router.navigate('/projects', { viewTransition: false });
    expect(navigate).toHaveBeenLastCalledWith('/projects', { viewTransition: false });
    await router.navigate('/projects', { formMethod: 'post', formData: new FormData() });
    expect(navigate).toHaveBeenLastCalledWith(
      '/projects',
      expect.objectContaining({ viewTransition: true, formMethod: 'post' }),
    );
  });

  it('changes pages at once with less motion, or where the browser cannot', async () => {
    for (const document of [
      fakeDocument({ reduced: true }),
      fakeDocument({ transitions: false }),
    ]) {
      const router = threePages();
      const navigate = vi.spyOn(router, 'navigate');
      withPageTransitions(router, document);
      await router.navigate('/login');
      expect(navigate.mock.lastCall?.[1]).toBeUndefined();
      expect(router.state.location.pathname).toBe('/login');
    }
  });

  it('marks whether the path changes, for the brush to paint only new pages', async () => {
    const router = threePages();
    const document = fakeDocument();
    withPageTransitions(router, document);

    await router.navigate('/login');
    expect(document.documentElement.dataset.pageChange).toBe('yes');
  });
});
