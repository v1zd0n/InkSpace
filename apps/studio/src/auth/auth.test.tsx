import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { demoAccount } from '../mocks/db';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb } from '../test/server';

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
    await waitFor(() => expect(document.title).toBe('Вход · Sketch Site Builder'));
  });

  it('logs in and comes back to the page the visitor wanted', async () => {
    const { router, user } = renderApp('/p/demo-blog/edit');
    await screen.findByRole('heading', { level: 1, name: 'Вход' });
    expect(router.state.location.search).toBe('?redirectTo=%2Fp%2Fdemo-blog%2Fedit');

    await fillLogin(user, demoAccount.password);

    expect(await screen.findByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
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
    expect(mockDb.sessionUser()).toBeNull();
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
    await user.type(screen.getByLabelText('Имейл'), 'ivan@primer.bg');
    await user.type(screen.getByLabelText('Парола'), 'tainaparola');
    await user.click(screen.getByRole('button', { name: 'Създай профил' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Моите проекти' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Все още нямате сайтове.')).toBeInTheDocument();
    expect(screen.getByText('Влезли сте като Иван')).toBeInTheDocument();
  });

  it('tells the password rule up front and checks it', async () => {
    const { user } = renderApp('/register');

    const password = await screen.findByLabelText('Парола');
    expect(password).toHaveAccessibleDescription('Поне 8 знака.');

    await user.type(screen.getByLabelText('Име'), 'Иван');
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
    expect(mockDb.sessionUser()).toBeNull();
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
