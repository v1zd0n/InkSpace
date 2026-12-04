import { prepareAnnouncer } from '@ssb/a11y';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError, apiUrl } from '../api/client';
import { standInGitHubToken } from '../mocks/githubStandIn';
import { addAccount } from '../mocks/supabase/state';
import { useSessionStore } from '../session/sessionStore';
import { storedGitHubToken } from '../supabase/github';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb, mockSupabase, server } from '../test/server';
import { GitHubRepositoryPart } from './GitHubRepository';
import { resetGitHub } from './githubStore';
import { suggestedRepositoryName, validRepositoryName } from './NewRepository';
import { problemOf } from './problems';

beforeEach(resetGitHub);

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** An account that signed in with GitHub, with a project; `scopes` gives it a kept token. */
function gitHubAccount(scopes: string | null = 'public_repo', token?: string) {
  const account = addAccount(mockSupabase.state, {
    email: 'github@stand-in.test',
    password: '',
    provider: 'github',
    metadata: { user_name: 'github-artist', full_name: 'GitHub Artist' },
  });
  loginAs(account.id);
  // The mock API learns the account from its token, as on its first request.
  mockDb.useBearer(mockSupabase.session(account.id).access_token);
  const project = mockDb.createProject(account.id, 'Пекарна Роза');
  mockDb.useBearer(null);
  if (scopes !== null) {
    window.sessionStorage.setItem(
      'ssb.github',
      JSON.stringify({
        userId: account.id,
        token: token ?? standInGitHubToken(scopes),
        scopes: scopes.split(' '),
      }),
    );
  }
  return { account, project };
}

async function openPart(projectId: string) {
  const { user } = renderApp(`/p/${projectId}/manage/publishing`);
  const part = await screen.findByRole('region', { name: 'GitHub репо' });
  return { user, part };
}

describe('the helpers of "Създай GitHub репо"', () => {
  it('suggests a name from the project and checks names as GitHub does', () => {
    expect(suggestedRepositoryName('Пекарна Роза')).toBe('pekarna-roza');
    expect(validRepositoryName('pekarna-roza')).toBe(true);
    for (const name of ['', '.', 'пекарна', 'a b', 'site.git', 'x'.repeat(101)]) {
      expect(validRepositoryName(name)).toBe(false);
    }
  });

  it('turns the API answers into problems', () => {
    expect(problemOf(new ApiError(409, 'github_name_taken'))).toBe('nameTaken');
    expect(problemOf(new ApiError(400, 'github_bad_name'))).toBe('nameInvalid');
    expect(problemOf(new ApiError(422, 'github_token_invalid'))).toBe('tokenExpired');
    expect(problemOf(new ApiError(403, 'github_forbidden'))).toBe('noPermission');
    expect(problemOf(new ApiError(502, 'github_unreachable'))).toBe('network');
    expect(problemOf(new TypeError('Failed to fetch'))).toBe('network');
    expect(
      problemOf(
        new ApiError(502, 'github_failed', {}, { repositoryUrl: 'https://github.com/a/b' }),
      ),
    ).toBe('partial');
    expect(problemOf(new ApiError(500, 'oops'))).toBe('failed');
  });
});

describe('"Създай GitHub репо" in Publishing', () => {
  it('creates a repository with a licence and GitHub Pages, and then is about it', async () => {
    prepareAnnouncer();
    const { project } = gitHubAccount();
    const { user, part } = await openPart(project.id);

    const name = await within(part).findByRole('textbox', { name: 'Име на репото' });
    expect(name).toHaveValue('pekarna-roza');
    expect(within(part).getByRole('checkbox', { name: /GitHub Pages/ })).toBeChecked();
    expect(within(part).getByRole('checkbox', { name: /Частно репо/ })).not.toBeChecked();
    await user.selectOptions(within(part).getByRole('combobox', { name: 'Лиценз' }), 'gpl-3.0');
    await user.click(within(part).getByRole('button', { name: 'Създай GitHub репо' }));

    const done =
      'Репото github-artist/pekarna-roza е създадено. Сайтът ще е на https://github-artist.github.io/pekarna-roza/ до минута-две.';
    await waitFor(() => expect(liveText()).toBe(done));
    expect(
      within(part).getByRole('link', { name: /Репото в GitHub: github-artist\/pekarna-roza/ }),
    ).toHaveAttribute('href', 'https://github.com/github-artist/pekarna-roza');
    expect(within(part).getByRole('link', { name: /Сайтът в GitHub Pages/ })).toHaveAttribute(
      'href',
      'https://github-artist.github.io/pekarna-roza/',
    );
    expect(within(part).getByText(/README за сайта и лиценз GPL 3.0/)).toBeInTheDocument();

    // Sending now: nothing changed since.
    await user.click(within(part).getByRole('button', { name: 'Изпрати промените сега' }));
    await waitFor(() => expect(liveText()).toBe('В GitHub вече е същата версия.'));

    // When the changes go, kept by the API.
    const publish = within(part).getByRole('radio', { name: 'Когато публикувам сайта' });
    expect(within(part).getByRole('radio', { name: /Сами/ })).toBeChecked();
    await user.click(publish);
    await waitFor(() => expect(liveText()).toBe('Запазено кога се пращат промените.'));
    expect(publish).toBeChecked();

    // Forgetting it asks first, and the form comes back.
    await user.click(within(part).getByRole('button', { name: 'Прекъсни връзката' }));
    const dialog = screen.getByRole('alertdialog', {
      name: 'Да се прекъсне ли връзката с репото?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Прекъсни връзката' }));
    expect(
      await within(part).findByRole('button', { name: 'Създай GitHub репо' }),
    ).toBeInTheDocument();
  });

  it('marks a taken name on the field and moves focus there', async () => {
    prepareAnnouncer();
    const { project } = gitHubAccount();
    const { user, part } = await openPart(project.id);
    const name = await within(part).findByRole('textbox', { name: 'Име на репото' });
    await user.clear(name);
    await user.type(name, 'portfolio');
    await user.click(within(part).getByRole('button', { name: 'Създай GitHub репо' }));

    const taken = 'Вече имате репо с това име в GitHub. Изберете друго име.';
    await waitFor(() => expect(liveText()).toBe(taken));
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(name).toHaveAccessibleDescription(expect.stringContaining(taken));
    expect(name).toHaveFocus();
  });

  it('refuses a bad name before asking the API', async () => {
    prepareAnnouncer();
    const { project } = gitHubAccount();
    const { user, part } = await openPart(project.id);
    const name = await within(part).findByRole('textbox', { name: 'Име на репото' });
    await user.clear(name);
    await user.type(name, 'моят сайт');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(name).toHaveAttribute('aria-invalid', 'true'));
    await waitFor(() => expect(liveText()).toContain('Името може да има само латински букви'));
  });

  it('asks to connect GitHub again when GitHub refuses the token', async () => {
    prepareAnnouncer();
    const { account, project } = gitHubAccount('public_repo', 'gho_revoked');
    const { user, part } = await openPart(project.id);
    await user.click(await within(part).findByRole('button', { name: 'Създай GitHub репо' }));

    await waitFor(() =>
      expect(liveText()).toBe(
        'Връзката с GitHub е изтекла или е отменена. Свържете GitHub отново.',
      ),
    );
    expect(within(part).getByRole('button', { name: 'Свържи GitHub' })).toBeInTheDocument();
    expect(storedGitHubToken(account.id)).toBeNull();
  });

  it('says when GitHub cannot be reached', async () => {
    prepareAnnouncer();
    server.use(
      http.post(apiUrl('/projects/:projectId/github-repository'), () => HttpResponse.error()),
    );
    const { project } = gitHubAccount();
    const { user, part } = await openPart(project.id);
    await user.click(await within(part).findByRole('button', { name: 'Създай GitHub репо' }));
    await waitFor(() => expect(within(part).getByText(/GitHub не отговаря/)).toBeInTheDocument());
  });

  it('needs a wider permission for a private repository', async () => {
    const { project } = gitHubAccount('public_repo');
    const { user, part } = await openPart(project.id);
    await user.click(await within(part).findByRole('checkbox', { name: /Частно репо/ }));
    expect(within(part).getByText(/За частно репо GitHub иска/)).toBeInTheDocument();
    expect(within(part).getByRole('button', { name: 'Свържи GitHub' })).toBeInTheDocument();
    expect(
      within(part).getByRole('checkbox', { name: /GitHub Pages/ }),
    ).toHaveAccessibleDescription('GitHub Pages на частно репо иска платен план в GitHub.');
  });

  it('offers to connect GitHub to an account that signs in another way', async () => {
    loginAsDemo();
    const { part } = await openPart('demo-blog');
    expect(await within(part).findByRole('button', { name: 'Свържи GitHub' })).toBeInTheDocument();
  });

  it('asks to connect again in a tab without the permission, keeping the repository', async () => {
    const { account, project } = gitHubAccount();
    const first = await openPart(project.id);
    await first.user.click(
      await within(first.part).findByRole('button', { name: 'Създай GitHub репо' }),
    );
    await within(first.part).findByRole('link', { name: /Репото в GitHub/ });
    window.sessionStorage.clear();
    expect(storedGitHubToken(account.id)).toBeNull();
    await first.user.click(
      within(first.part).getByRole('button', { name: 'Изпрати промените сега' }),
    );
    expect(
      await within(first.part).findByRole('button', { name: 'Свържи GitHub' }),
    ).toBeInTheDocument();
    expect(within(first.part).getByText(/промените чакат/)).toBeInTheDocument();
  });
});

describe('"Свържи GitHub"', () => {
  it('goes to GitHub asking to create repositories and comes back to the same page', async () => {
    prepareAnnouncer();
    const { account } = gitHubAccount(null);
    useSessionStore.getState().setUser({ id: account.id, email: account.email, name: 'A' });
    const go = vi.fn();
    const router = createMemoryRouter(
      [
        {
          path: '/p/:id/manage/publishing',
          element: <GitHubRepositoryPart projectId="p1" projectName="Пекарна" go={go} />,
        },
      ],
      { initialEntries: ['/p/p1/manage/publishing'] },
    );
    render(<RouterProvider router={router} />);
    const user = userEvent.setup();

    expect(await screen.findByText(/InkSpace има нужда от разрешение/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Свържи GitHub' }));
    await waitFor(() => expect(go).toHaveBeenCalledOnce());
    const target = new URL(String(go.mock.calls[0]?.[0]));
    expect(target.searchParams.get('provider')).toBe('github');
    expect(target.searchParams.get('scopes')).toBe('public_repo');
    const back = new URL(target.searchParams.get('redirect_to') ?? '');
    expect(back.searchParams.get('redirectTo')).toBe('/p/p1/manage/publishing?github=1');
    await waitFor(() => expect(liveText()).toBe('Отварям GitHub…'));
  });

  it('says what to do when GitHub cannot be added to this account', async () => {
    prepareAnnouncer();
    server.use(
      http.get('*/auth/v1/user/identities/authorize', () =>
        HttpResponse.json(
          { error_code: 'manual_linking_disabled', msg: 'Manual linking is disabled' },
          { status: 404 },
        ),
      ),
    );
    loginAsDemo();
    const { user, part } = await openPart('demo-blog');
    await user.click(await within(part).findByRole('button', { name: 'Свържи GitHub' }));
    expect(await within(part).findByText(/влезте с „Продължи с GitHub“/)).toBeInTheDocument();
  });
});

describe('"GitHub" in the editor', () => {
  // The editor is big: loaded before the tests, so they do not wait for it.
  beforeAll(() => import('../editor/EditorPage'), 60_000);

  it('opens the dialog, makes the repository and then says that the site is sent', async () => {
    prepareAnnouncer();
    const { project } = gitHubAccount();
    const { user } = renderApp(`/p/${project.id}/edit`);
    const button = await screen.findByRole('button', { name: 'Създай GitHub репо' });
    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: 'GitHub репо' });
    await user.click(await within(dialog).findByRole('button', { name: 'Създай GitHub репо' }));
    await within(dialog).findByRole('link', { name: /Репото в GitHub/ });
    await user.click(within(dialog).getByRole('button', { name: 'Затвори' }));
    expect(screen.queryByRole('dialog', { name: 'GitHub репо' })).toBeNull();
    expect(screen.getByRole('button', { name: /^GitHub/ })).toHaveFocus();
    expect(screen.getByRole('button', { name: /^GitHub/ })).toHaveAccessibleName('GitHub: пратено');
  });

  it('opens by itself when GitHub sends the person back, and says if it did not connect', async () => {
    const { project } = gitHubAccount(null);
    const { user, router } = renderApp(`/p/${project.id}/edit?github=failed`);
    const dialog = await screen.findByRole('dialog', { name: 'GitHub репо' });
    expect(await within(dialog).findByText(/GitHub не се свърза/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Затвори' }));
    await waitFor(() => expect(router.state.location.search).not.toContain('github'));
  });
});
