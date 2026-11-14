import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl } from '../../api/client';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { mockDb, server } from '../../test/server';
import { useEditorStore } from '../editorStore';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

async function openEditor() {
  const demo = loginAsDemo();
  const result = renderApp('/p/demo-blog/edit?mode=blocks');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  return { ...result, demo, button: screen.getByRole('button', { name: 'Публикувай' }) };
}

describe('publishing from the editor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('saves what is not saved, publishes and shows the address', async () => {
    const { user, demo, button } = await openEditor();
    act(() =>
      useEditorStore
        .getState()
        .apply(
          [{ type: 'updateProps', id: 'hero-title', patch: { text: 'Новото заглавие' } }],
          'промяна',
        ),
    );

    await user.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Сайтът е публикуван' });
    expect(dialog).toHaveAccessibleDescription('Хората вече го виждат на този адрес:');
    const address = within(dialog).getByRole('link', { name: /demo-blog\.example/ });
    expect(address).toHaveAttribute('href', 'https://demo-blog.example');
    await waitFor(() => expect(address).toHaveFocus());
    // The change was saved before the site went online.
    expect(
      mockDb.getPage(demo.id, 'demo-blog', 'blog-home')?.page.root.children[0]?.children[0]?.props
        .text,
    ).toBe('Новото заглавие');
    await waitFor(() =>
      expect(liveText()).toBe('Сайтът е публикуван на адрес https://demo-blog.example.'),
    );
    // What went online is checked at once; its result is said after the address.
    expect(await within(dialog).findByText(/^Намерихме \d+ неща? за оправяне/)).toBeVisible();
    expect(within(dialog).getByRole('link', { name: 'Виж отчета' })).toHaveAttribute(
      'href',
      '/p/demo-blog/manage/publishing',
    );
    await waitFor(() => expect(liveText()).toMatch(/^Намерихме/), { timeout: 4000 });

    await user.click(within(dialog).getByRole('button', { name: 'Готово' }));
    expect(dialog).not.toHaveAttribute('open');
    expect(button).toHaveFocus();
  });

  it('says when publishing fails and tries again on request', async () => {
    let calls = 0;
    server.use(
      http.post(apiUrl('/projects/:projectId/publish'), () => {
        calls += 1;
        return calls === 1 ? HttpResponse.json({}, { status: 500 }) : undefined;
      }),
    );
    const { user, button } = await openEditor();

    await user.click(button);
    const failed = await screen.findByRole('dialog', { name: 'Сайтът не е публикуван' });
    expect(failed).toHaveAccessibleDescription(/Публикуването не успя/);
    const retry = within(failed).getByRole('button', { name: 'Опитай отново' });
    await waitFor(() => expect(retry).toHaveFocus());

    await user.click(retry);
    expect(await screen.findByRole('dialog', { name: 'Сайтът е публикуван' })).toBeInTheDocument();
  });

  it('does not publish while changes cannot be saved, and says why', async () => {
    const { user, button } = await openEditor();
    server.use(
      http.post(apiUrl('/projects/:projectId/pages/:pageId/operations'), () =>
        HttpResponse.error(),
      ),
    );
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() =>
      useEditorStore
        .getState()
        .apply(
          [{ type: 'updateProps', id: 'hero-title', patch: { text: 'Без връзка' } }],
          'промяна',
        ),
    );

    await user.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Сайтът не е публикуван' });
    expect(dialog).toHaveAccessibleDescription(/Няма връзка/);
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(dialog).not.toHaveAttribute('open');
  });
});
