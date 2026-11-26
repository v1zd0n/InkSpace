import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useSessionStore } from '../session/sessionStore';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { projectHue } from './ProjectsPage';

describe('project list', () => {
  it('lists the projects with their state and links to edit and manage each one', async () => {
    loginAsDemo();
    renderApp('/projects');

    await screen.findByRole('heading', { level: 1, name: 'Моите проекти' });
    await waitFor(() => expect(document.title).toBe('Моите проекти · InkSpace'));

    const main = screen.getByRole('main');
    const names = within(main)
      .getAllByRole('heading', { level: 2 })
      .map((heading) => heading.textContent);
    expect(names).toEqual(['Моят блог', 'Пекарна „Слънце“', 'Портфолио на Иван']);

    const blog = within(main).getAllByRole('listitem')[0];
    expect(blog).toHaveTextContent('Последна промяна: 8 октомври 2026 г.');
    expect(blog).toHaveTextContent('Публикуван');
    expect(screen.getByRole('link', { name: 'Редактирай „Моят блог“' })).toHaveAttribute(
      'href',
      '/p/demo-blog/edit',
    );
    expect(screen.getByRole('link', { name: 'Управление на „Моят блог“' })).toHaveAttribute(
      'href',
      '/p/demo-blog/manage',
    );
  });

  it('moves focus to the editor heading after opening a project', async () => {
    loginAsDemo();
    const { user } = renderApp('/projects');

    await user.click(await screen.findByRole('link', { name: 'Редактирай „Моят блог“' }));

    // The editor opens on painting, where it starts.
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: 'Рисунка за „Моят блог“',
    });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('marks the current page in the menu', async () => {
    loginAsDemo();
    const { user } = renderApp('/projects');

    await user.click(await screen.findByRole('button', { name: 'Меню на страницата' }));
    const menu = within(screen.getByRole('dialog', { name: 'Меню' })).getByRole('navigation', {
      name: 'Страници',
    });
    expect(within(menu).getByRole('link', { name: 'Моите проекти' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(menu).getByRole('link', { name: 'Нов сайт' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('goes to the login page when the session has ended on the server', async () => {
    // The studio still thinks someone is logged in, but the API has no session any more.
    useSessionStore.getState().setUser({ id: 'user-demo', email: 'demo@primer.bg', name: 'Демо' });
    const { router } = renderApp('/projects');

    expect(await screen.findByRole('heading', { level: 1, name: 'Вход' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(useSessionStore.getState().status).toBe('anonymous');
  });
});

describe('projectHue', () => {
  it('gives each project a warm hue of its own that never changes', () => {
    expect(projectHue('demo-blog')).toBe(projectHue('demo-blog'));
    expect(projectHue('demo-blog')).not.toBe(projectHue('demo-bakery'));
    for (const id of ['', 'a', 'demo-blog', 'проект-с-дълго-име']) {
      expect(projectHue(id)).toBeGreaterThanOrEqual(0);
      expect(projectHue(id)).toBeLessThanOrEqual(45);
    }
  });
});

describe('project list cards', () => {
  it('greet the user and end with a card that starts a new site', async () => {
    loginAsDemo();
    renderApp('/projects');
    await screen.findByRole('heading', { level: 1, name: 'Моите проекти' });

    const main = screen.getByRole('main');
    expect(within(main).getByText('Здравейте, Демо потребител')).toBeInTheDocument();
    const newCard = within(main).getByRole('link', {
      name: 'Нов сайт Започнете с няколко въпроса или със скица.',
    });
    expect(newCard).toHaveAttribute('href', '/new');
  });
});
