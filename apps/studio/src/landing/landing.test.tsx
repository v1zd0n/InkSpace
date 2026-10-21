import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';

const heroTitle = 'WEBSITE';

describe('start page', () => {
  it('explains the idea and leads visitors to create an account or log in', async () => {
    const { router } = renderApp('/');

    expect(await screen.findByRole('heading', { level: 1, name: heroTitle })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    await waitFor(() => expect(document.title).toBe('Начало · Sketch Site Builder'));

    const main = screen.getByRole('main');
    const sections = within(main)
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(sections).toEqual([
      'От скица до сайт в три стъпки',
      'Опитайте сами',
      'Всичко, което ви трябва',
      'Изберете как ви е най-удобно',
      'Нарисувайте символ – получете блок',
      'Направено за всеки',
      'За кого е',
      'Готови ли сте за първия си сайт?',
    ]);

    const hero = within(main).getByRole('region', { name: heroTitle });
    expect(within(hero).getByText('Всеки сайт започва с една рисунка.')).toBeInTheDocument();
    expect(within(hero).getByRole('link', { name: 'Създайте профил' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(within(hero).getByRole('link', { name: 'Вход' })).toHaveAttribute('href', '/login');
  });

  it('lists the three steps in order and names every symbol in words', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const steps = screen.getByRole('region', { name: 'От скица до сайт в три стъпки' });
    expect(
      within(within(steps).getByRole('list')).getAllByRole('heading', { level: 3 }),
    ).toHaveLength(3);
    const legend = screen.getByRole('region', { name: 'Нарисувайте символ – получете блок' });
    expect(within(legend).getByRole('list')).toHaveTextContent(
      /Снимка.*Правоъгълник с хикс.*Текст.*Зигзагообразни линии/,
    );
  });

  it('offers the projects instead of the login to people who are logged in', async () => {
    loginAsDemo();
    const { router, user } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    expect(screen.queryByRole('link', { name: 'Вход' })).not.toBeInTheDocument();
    const hero = screen.getByRole('region', { name: heroTitle });
    await user.click(within(hero).getByRole('link', { name: 'Към моите проекти' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Моите проекти' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/projects');
  });

  it('has login and registration links in the header of every public page', async () => {
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { level: 1, name: 'Вход' });

    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Вход' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(within(header).getByRole('link', { name: 'Създайте профил' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Създаване на профил' }),
    ).toBeInTheDocument();
  });
});
