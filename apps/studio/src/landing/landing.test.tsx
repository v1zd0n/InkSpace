import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';

const heroTitle = 'Нарисувайте сайта. Ние ще го построим.';

describe('start page', () => {
  it('explains the idea and leads visitors to create an account or log in', async () => {
    const { router } = renderApp('/');

    expect(await screen.findByRole('heading', { level: 1, name: heroTitle })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    await waitFor(() => expect(document.title).toBe('InkSpace – достъпен конструктор на сайтове'));
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute(
      'content',
      expect.stringContaining('Нарисувайте сайта си'),
    );

    const main = screen.getByRole('main');
    const sections = within(main)
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(sections).toEqual([
      'От скица до сайт в три стъпки.',
      'Опитайте сами.',
      'Всичко, което ви трябва.',
      'Изберете как ви е най-удобно.',
      'Направено за всеки.',
      'Истински сайтове от първия ден.',
      'Имате въпрос?',
      'Готови ли сте за първия си сайт?',
    ]);

    const hero = within(main).getByRole('region', { name: heroTitle });
    expect(within(hero).getByRole('link', { name: 'Създайте профил' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(within(hero).getByRole('link', { name: 'Вход' })).toHaveAttribute('href', '/login');
    // Nothing moves for long by itself, so there is no button to stop it.
    expect(within(hero).queryByRole('button', { name: /анимациите/ })).not.toBeInTheDocument();
    // The page speaks of accessibility in words, without the name of the guidelines.
    expect(main).not.toHaveTextContent('WCAG');
  });

  it('opens a menu of the chapters and goes to the one chosen', async () => {
    const { user } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const open = screen.getByRole('button', { name: 'Меню на страницата' });
    await user.click(open);
    const menu = within(screen.getByRole('dialog', { name: 'Меню' })).getByRole('navigation', {
      name: 'На тази страница',
    });
    const links = within(menu).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      '01Начало',
      '02Как работи',
      '03Опитайте сами',
      '04Инструментите',
      '05За всеки',
      '06Галерията',
      '07Въпроси',
    ]);
    expect(links[0]).toHaveFocus();
    for (const link of links) {
      expect(document.getElementById(link.getAttribute('href')!.slice(1))).toBeInTheDocument();
    }

    await user.click(within(menu).getByRole('link', { name: 'За всеки' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Направено за всеки.' })).toHaveFocus();

    await user.click(open);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Затвори' }));
    expect(open).toHaveFocus();
  });

  it('tells how a drawing becomes a page, names every symbol and every promise', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const how = screen.getByRole('region', { name: 'От скица до сайт в три стъпки.' });
    const steps = within(how).getAllByRole('list')[0]!;
    expect(
      within(steps)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent),
    ).toEqual(['Рисувате', 'Разпознаваме', 'Подреждаме']);
    expect(
      within(how).getByRole('heading', { level: 3, name: 'Нарисувайте символ – получете блок.' }),
    ).toBeInTheDocument();
    expect(within(how).getAllByRole('list')[1]).toHaveTextContent(
      /Снимка.*Правоъгълник с хикс.*Текст.*Зигзагообразни линии/,
    );

    const everyone = screen.getByRole('region', { name: 'Направено за всеки.' });
    expect(within(everyone).getByText('Всичко работи само с клавиатура')).toBeInTheDocument();
    expect(
      within(everyone).getByRole('heading', { level: 3, name: 'За кого е' }),
    ).toBeInTheDocument();
    expect(within(everyone).getByText('Учители и ученици')).toBeInTheDocument();
  });

  it('hangs the five templates on the line, each named with its parts', async () => {
    renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const gallery = screen.getByRole('region', { name: 'Истински сайтове от първия ден.' });
    const figures = await within(gallery).findAllByRole('figure');
    expect(figures.map((figure) => within(figure).getByRole('strong').textContent)).toEqual([
      'Блог',
      'Портфолио',
      'Малък бизнес',
      'Организация',
      'Събитие',
    ]);
    expect(figures[0]).toHaveTextContent('Начало · Статии · Мисъл · За мен · Контакти');
  });

  it('answers the common questions on cards that open', async () => {
    const { user } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: heroTitle });

    const faq = screen.getByRole('region', { name: 'Имате въпрос?' });
    const questions = within(faq).getAllByText(/\?$/, { selector: 'summary' });
    expect(questions).toHaveLength(6);
    const first = questions[0]!.closest('details')!;
    expect(first).not.toHaveAttribute('open');
    await user.click(questions[0]!);
    expect(first).toHaveAttribute('open');
    expect(within(first).getByText(/^Не\. Рисувате страницата/)).toBeVisible();

    // One question at a time: the next one closes the first.
    const second = questions[1]!.closest('details')!;
    await user.click(questions[1]!);
    expect(second).toHaveAttribute('open');
    expect(first).not.toHaveAttribute('open');
    await user.click(questions[1]!);
    expect(second).not.toHaveAttribute('open');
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

  it('reaches the login and the registration from the menu of every public page', async () => {
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { level: 1, name: 'Вход' });

    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'InkSpace' })).toHaveAttribute('href', '/');
    await user.click(within(header).getByRole('button', { name: 'Меню на страницата' }));
    const menu = screen.getByRole('dialog', { name: 'Меню' });
    // Only the start page has chapters to go to.
    expect(
      within(menu).queryByRole('navigation', { name: 'На тази страница' }),
    ).not.toBeInTheDocument();
    const pages = within(menu).getByRole('navigation', { name: 'Страници' });
    expect(within(pages).getByRole('link', { name: 'Вход' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(menu).getByLabelText('Език')).toBeInTheDocument();

    await user.click(within(pages).getByRole('link', { name: 'Създайте профил' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Създаване на профил' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
