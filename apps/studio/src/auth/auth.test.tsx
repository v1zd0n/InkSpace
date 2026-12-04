import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { demoAccount } from '../mocks/db';
import { currentUser } from '../supabase/auth';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockSupabase } from '../test/server';

async function fillLogin(user: ReturnType<typeof renderApp>['user'], password: string) {
  await user.type(await screen.findByLabelText('Имейл'), demoAccount.email);
  await user.type(screen.getByLabelText('Парола'), password);
  await user.click(screen.getByRole('button', { name: 'Влез' }));
}

describe('login', () => {
  it('sends anonymous visitors of a page that needs login to the login page', async () => {
    const { router } = renderApp('/projects');

    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    await waitFor(() => expect(document.title).toBe('Вход · InkSpace'));
  });

  it('logs in and comes back to the page the visitor wanted', async () => {
    const { router, user } = renderApp('/p/demo-blog/edit');
    await screen.findByRole('heading', { level: 1, name: 'Вход' });
    expect(router.state.location.search).toBe('?redirectTo=%2Fp%2Fdemo-blog%2Fedit');

    await fillLogin(user, demoAccount.password);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/p/demo-blog/edit');
  });

  it('explains empty fields and focuses the first one', async () => {
    const { user } = renderApp('/login');

    await user.click(await screen.findByRole('button', { name: 'Влез' }));

    const email = screen.getByLabelText('Имейл');
    await waitFor(() => expect(email).toHaveFocus());
    expect(email).toBeInvalid();
    expect(email).toHaveAccessibleDescription('Въведете имейл.');
    expect(screen.getByLabelText('Парола')).toHaveAccessibleDescription('Въведете парола.');
  });

  it('says so when the email or the password is wrong', async () => {
    const { user } = renderApp('/login');

    await fillLogin(user, 'wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent('Имейлът или паролата не са верни.');
    expect(screen.getByLabelText('Имейл')).toHaveValue(demoAccount.email);
    expect(await currentUser()).toBeNull();
  });

  it('sends logged-in users from the login page to their projects', async () => {
    loginAsDemo();
    renderApp('/login');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Моите проекти' }),
    ).toBeInTheDocument();
  });
});

describe('registration', () => {
  it('creates an account, logs it in and shows the empty project list', async () => {
    const { user } = renderApp('/register');

    await user.type(await screen.findByLabelText('Име'), 'Иван');
    await user.type(screen.getByLabelText('Потребителско име'), 'Ivan.P');
    await user.type(screen.getByLabelText('Имейл'), 'ivan@primer.bg');
    await user.type(screen.getByLabelText('Парола'), 'tainaparola');
    await user.click(screen.getByRole('button', { name: 'Създай профил' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Моите проекти' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Все още нямате сайтове.')).toBeInTheDocument();
    expect(screen.getByText('Влезли сте като Иван')).toBeInTheDocument();
    // The profile has the username in small letters, for friends to find it.
    const profile = [...mockSupabase.state.profiles.values()].find(
      (p) => p.display_name === 'Иван',
    );
    expect(profile?.username).toBe('ivan.p');
  });

  it('tells the password rule up front and checks it', async () => {
    const { user } = renderApp('/register');

    const password = await screen.findByLabelText('Парола');
    expect(password).toHaveAccessibleDescription('Поне 8 знака.');

    await user.type(screen.getByLabelText('Име'), 'Иван');
    await user.type(screen.getByLabelText('Потребителско име'), 'ivan');
    await user.type(screen.getByLabelText('Имейл'), 'ivan@primer.bg');
    await user.type(password, '1234');
    await user.click(screen.getByRole('button', { name: 'Създай профил' }));

    await waitFor(() => expect(password).toHaveFocus());
    expect(password).toHaveAccessibleDescription(
      'Поне 8 знака. Паролата трябва да е поне 8 знака.',
    );
  });

  it('marks an email that already has an account', async () => {
    const { user } = renderApp('/register');

    await user.type(await screen.findByLabelText('Име'), 'Друг');
    await user.type(screen.getByLabelText('Потребителско име'), 'drug');
    await user.type(screen.getByLabelText('Имейл'), demoAccount.email);
    await user.type(screen.getByLabelText('Парола'), 'tainaparola');
    await user.click(screen.getByRole('button', { name: 'Създай профил' }));

    const email = screen.getByLabelText('Имейл');
    await waitFor(() => expect(email).toHaveFocus());
    expect(email).toHaveAccessibleDescription(
      'Вече има профил с този имейл. Влезте или използвайте друг имейл.',
    );
  });

  it('keeps the page to come back to when switching between login and registration', async () => {
    renderApp('/login?redirectTo=%2Fnew');

    await screen.findByRole('heading', { level: 1, name: 'Вход' });

    // The link under the form (the header has a plain one too).
    const main = screen.getByRole('main');
    expect(within(main).getByRole('link', { name: 'Създайте профил' })).toHaveAttribute(
      'href',
      '/register?redirectTo=%2Fnew',
    );
  });
});

describe('logout', () => {
  it('ends the session and opens the start page', async () => {
    loginAsDemo();
    const { router, user } = renderApp('/projects');

    await user.click(await screen.findByRole('button', { name: 'Меню на страницата' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Меню' })).getByRole('button', { name: 'Изход' }),
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Нарисувайте сайта. Ние ще го построим.',
      }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(await currentUser()).toBeNull();
  });
});

describe('login and registration frame', () => {
  it('puts the form before the story of the product, so it is reached first', async () => {
    renderApp('/login');
    const heading = await screen.findByRole('heading', { level: 1, name: 'Вход' });
    const story = screen.getByText('Нарисувайте сайта си. Ние ще го построим.');

    expect(screen.getByText('Работи с клавиатура и екранен четец')).toBeInTheDocument();
    expect(heading.compareDocumentPosition(story) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('accounts with Supabase', () => {
  it('marks a username that is taken, after asking before the account is made', async () => {
    const { user } = renderApp('/register');

    await user.type(await screen.findByLabelText('Име'), 'Друг');
    const username = screen.getByLabelText('Потребителско име');
    expect(username).toHaveAccessibleDescription(
      'По него ви намират приятелите. Малки латински букви, цифри, _ и . – от 3 до 20 знака.',
    );
    await user.type(username, 'Demo');
    await user.type(screen.getByLabelText('Имейл'), 'drug@primer.bg');
    await user.type(screen.getByLabelText('Парола'), 'tainaparola');
    await user.click(screen.getByRole('button', { name: 'Създай профил' }));

    await waitFor(() => expect(username).toHaveFocus());
    expect(username).toHaveAccessibleDescription(
      expect.stringContaining('Това потребителско име е заето. Изберете друго.'),
    );
    expect([...mockSupabase.state.users.values()].map((account) => account.email)).not.toContain(
      'drug@primer.bg',
    );
  });

  it('sends the e-mail with a link to a new password without telling whether the account exists', async () => {
    const { user } = renderApp('/login');
    await user.click(await screen.findByRole('link', { name: 'Забравена парола?' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Забравена парола' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Изпрати връзката' }));
    await waitFor(() => expect(screen.getByLabelText('Имейл')).toHaveFocus());

    await user.type(screen.getByLabelText('Имейл'), 'nyakoy@primer.bg');
    await user.click(screen.getByRole('button', { name: 'Изпрати връзката' }));
    const sent = await screen.findByRole('status');
    expect(sent).toHaveTextContent(
      'Ако има профил с имейл nyakoy@primer.bg, след малко ще получите писмо',
    );
    await waitFor(() => expect(sent).toHaveFocus());
  });

  it('takes a new password after the link, and says when the link is old', async () => {
    const old = renderApp('/reset-password');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Връзката е стара или вече е използвана.',
    );
    old.router.dispose();

    loginAsDemo();
    const { user } = renderApp('/reset-password');
    await user.type(await screen.findByLabelText('Нова парола'), 'novaparola1');
    await user.click(screen.getByRole('button', { name: 'Запази паролата' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Паролата е сменена. Вече сте влезли.',
    );
    expect(mockSupabase.state.users.get('user-demo')?.password).toBe('novaparola1');
  });

  it('comes back from Google or GitHub signed in, or says it did not work', async () => {
    loginAsDemo();
    const signedIn = renderApp('/auth/callback?redirectTo=%2Fnew');
    await waitFor(() => expect(signedIn.router.state.location.pathname).toBe('/new'));
    signedIn.router.dispose();

    renderApp('/auth/callback?error=access_denied');
    expect(await screen.findByRole('alert')).toHaveTextContent('Входът не успя или беше отказан.');
  });

  it('brings a signed-in person back when GitHub could not be connected', async () => {
    loginAsDemo();
    const { router } = renderApp(
      '/auth/callback?error=access_denied&redirectTo=%2Fprofile%3Fgithub%3D1',
    );
    await waitFor(() => expect(router.state.location.pathname).toBe('/profile'));
    expect(router.state.location.search).toBe('?github=failed');
  });
});
