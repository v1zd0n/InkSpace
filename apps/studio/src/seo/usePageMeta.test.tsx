import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';

import { type PageMeta, usePageMeta } from './usePageMeta';

function Page(meta: PageMeta) {
  usePageMeta(meta);
  return null;
}

const head = (selector: string, attribute = 'content') =>
  document.head.querySelector(selector)?.getAttribute(attribute) ?? null;

afterEach(() => {
  document.head.querySelectorAll('meta, link[rel="canonical"]').forEach((tag) => tag.remove());
});

describe('usePageMeta', () => {
  it('sets the description and the canonical address of a public page, and clears them after', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/help/',
          element: <Page title="Помощ – InkSpace" description="Кратки обяснения." />,
        },
        { path: '/projects', element: null },
      ],
      { initialEntries: ['/help/?q=publish'] },
    );
    render(<RouterProvider router={router} />);

    const origin = window.location.origin;
    expect(document.title).toBe('Помощ – InkSpace');
    expect(head('meta[name="description"]')).toBe('Кратки обяснения.');
    expect(head('meta[property="og:description"]')).toBe('Кратки обяснения.');
    expect(head('meta[property="og:title"]')).toBe('Помощ – InkSpace');
    expect(head('link[rel="canonical"]', 'href')).toBe(`${origin}/help`);
    expect(head('meta[property="og:url"]')).toBe(`${origin}/help`);
    expect(head('meta[name="robots"]')).toBeNull();

    await act(() => router.navigate('/projects'));
    expect(head('meta[name="description"]')).toBeNull();
    expect(head('link[rel="canonical"]', 'href')).toBeNull();
  });

  it('marks an error page noindex, without a canonical address', () => {
    const router = createMemoryRouter([{ path: '*', element: <Page noindex /> }], {
      initialEntries: ['/no-such-page'],
    });
    render(<RouterProvider router={router} />);
    expect(head('meta[name="robots"]')).toBe('noindex');
    expect(head('link[rel="canonical"]', 'href')).toBeNull();
  });
});
