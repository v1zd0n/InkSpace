import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl } from '../api/client';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { server } from '../test/server';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** The real API's answers for a link that works; the mock itself knows no links. */
function workingLink(accepted: string[]) {
  server.use(
    http.get(apiUrl('/invitations/:token'), ({ params }) =>
      params.token === 'tajna'
        ? HttpResponse.json({
            projectId: 'demo-blog',
            projectName: 'Пекарна Роза',
            role: 'editor',
            invitedBy: 'Ана',
          })
        : HttpResponse.json({ code: 'not_found', message: 'gone' }, { status: 404 }),
    ),
    http.post(apiUrl('/invitations/:token/accept'), ({ params }) => {
      accepted.push(String(params.token));
      return HttpResponse.json({ projectId: 'demo-blog', role: 'editor' });
    }),
  );
}

describe('the page of an invitation link', () => {
  it('says which site, role and person, and joins with one button', async () => {
    const accepted: string[] = [];
    workingLink(accepted);
    loginAsDemo();
    const { router, user } = renderApp('/join/tajna');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Покана за сайта „Пекарна Роза“' }),
    ).toBeVisible();
    expect(screen.getByText('Ана ви кани да работите по сайта като „Редактор“.')).toBeVisible();
    expect(screen.getByText('Редакторът променя и публикува сайта.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Приеми поканата' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/p/demo-blog/edit'));
    expect(accepted).toEqual(['tajna']);
    await waitFor(() => expect(liveText()).toContain('Вече сте в екипа на сайта.'));
  });

  it('says so when the link was used or cancelled', async () => {
    workingLink([]);
    loginAsDemo();
    renderApp('/join/stara');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Поканата не работи' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Към моите сайтове' })).toHaveAttribute(
      'href',
      '/projects',
    );
  });

  it('shows the problem when the link stops working before the button is pressed', async () => {
    workingLink([]);
    server.use(
      http.post(apiUrl('/invitations/:token/accept'), () =>
        HttpResponse.json({ code: 'not_found', message: 'gone' }, { status: 404 }),
      ),
    );
    loginAsDemo();
    const { user } = renderApp('/join/tajna');
    await user.click(await screen.findByRole('button', { name: 'Приеми поканата' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Поканата вече не работи. Помолете за нова.',
    );
  });

  it('sends people who are not signed in to the sign-in first, and back here after', async () => {
    workingLink([]);
    const { router } = renderApp('/join/tajna');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toContain(encodeURIComponent('/join/tajna'));
  });
});
