import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';

const heroTitle = 'Нарисувайте сайта. Ние ще го построим.';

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
      'От линия до мрежа.',
      'Нарисувайте символ – получете блок.',
      'Опитайте сами.',
      'Един редактор. Всеки начин на работа.',
      'Всичко, което ви трябва.',
      'Изберете как ви е най-удобно.',
      'Направено за всеки.',
      'Истински сайтове от първия ден.',
      'За кого е',
      'Започнете да създавате.',
    ]);

    const hero = within(main).getByRole('region', { name: heroTitle });
    expect(within(hero).getByRole('link', { name: 'Създайте профил' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(within(hero).getByRole('link', { name: 'Вход' })).toHaveAttribute('href', '/login');
    expect(
      within(hero).getByRole('img', {
        name: 'Чертеж на уеб страница с размерни линии: меню, голяма снимка и мрежа от карти.',
      }),
    ).toBeInTheDocument();
  });

  it('has an index of the four chapters that leads to each of them', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const index = screen.getByRole('navigation', { name: 'Съдържание' });
    const links = within(index).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      '01Чертежът',
      '02Мрежата',
      '03Студиото',
      '04Резултатът',
    ]);
    for (const link of links) {
      const target = link.getAttribute('href')!.slice(1);
      expect(document.getElementById(target)).toBeInTheDocument();
    }
  });

  it('tells how a drawing becomes a page, in three steps, and names every symbol in words', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const how = screen.getByRole('region', { name: 'От линия до мрежа.' });
    expect(
      within(within(how).getByRole('list')).getAllByRole('heading', { level: 3 }),
    ).toHaveLength(3);
    expect(within(how).getByText('Алгоритми $P и ShortStraw · 8 фигури')).toBeInTheDocument();
    const legend = screen.getByRole('region', { name: 'Нарисувайте символ – получете блок.' });
    expect(within(legend).getByRole('list')).toHaveTextContent(
      /Снимка.*Правоъгълник с хикс.*Текст.*Зигзагообразни линии/,
    );
  });

  it('shows the five templates as pages, each named with its parts', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const output = screen.getByRole('region', { name: 'Истински сайтове от първия ден.' });
    const figures = within(output).getAllByRole('figure');
    expect(figures.map((figure) => within(figure).getByRole('strong').textContent)).toEqual([
      'Блог',
      'Портфолио',
      'Малък бизнес',
      'Организация',
      'Събитие',
    ]);
    expect(figures[0]).toHaveTextContent('Начало · Статии · За мен · Контакти');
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
