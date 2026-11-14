import { prepareAnnouncer } from '@ssb/a11y';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb } from '../test/server';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

// Marks go through the mock API and reload the list; give them time on a busy machine.
const slow = { timeout: 5000 };

const shownNames = () =>
  within(screen.getByRole('list', { name: 'Сайтове' }))
    .queryAllByRole('heading', { level: 2 })
    .map((heading) => heading.textContent);

describe('projects in order', () => {
  it('are found by a word of the name, and the number shown is said', async () => {
    prepareAnnouncer();
    loginAsDemo();
    const { user } = renderApp('/projects');
    const search = await screen.findByRole('searchbox', { name: 'Търси по име' });
    expect(screen.getByRole('search')).toContainElement(search);

    await user.type(search, 'слън');
    expect(shownNames()).toEqual(['Пекарна „Слънце“']);
    await waitFor(() => expect(liveText()).toBe('Показан е 1 сайт.'), slow);
    // While searching, there is no card for a new site.
    expect(screen.queryByRole('link', { name: /Започнете с няколко въпроса/ })).toBeNull();

    await user.clear(search);
    await user.type(search, 'няма такъв');
    expect(screen.queryByRole('list', { name: 'Сайтове' })).toBeNull();
    expect(screen.getByText('Няма сайтове, които да отговарят на търсенето.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Покажи всички сайтове' }));
    expect(search).toHaveValue('');
    expect(shownNames()).toHaveLength(3);
  });

  it('are ordered by name, and the choice is remembered', async () => {
    loginAsDemo();
    const { user } = renderApp('/projects');
    const order = await screen.findByRole('combobox', { name: 'Подреди по' });
    await user.selectOptions(order, 'Име');
    expect(shownNames()).toEqual(['Моят блог', 'Пекарна „Слънце“', 'Портфолио на Иван']);
    await user.click(screen.getByRole('radio', { name: 'Публикувани' }));
    expect(shownNames()).toEqual(['Моят блог']);
    cleanup();

    renderApp('/projects');
    expect(await screen.findByRole('radio', { name: 'Публикувани' })).toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Подреди по' })).toHaveValue('name');
  });

  it('put a favourite first, and an archived one under "Архив" only', async () => {
    prepareAnnouncer();
    const demo = loginAsDemo();
    const { user } = renderApp('/projects');

    const star = await screen.findByRole('button', { name: 'Любим: „Портфолио на Иван“' });
    expect(star).toHaveAttribute('aria-pressed', 'false');
    await user.click(star);
    await waitFor(() => expect(shownNames()[0]).toBe('Портфолио на Иван'), slow);
    expect(screen.getByRole('button', { name: 'Любим: „Портфолио на Иван“' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await waitFor(
      () => expect(liveText()).toBe('„Портфолио на Иван“ е сред любимите и е най-отпред.'),
      slow,
    );
    await user.click(screen.getByRole('radio', { name: 'Любими' }));
    expect(shownNames()).toEqual(['Портфолио на Иван']);
    await user.click(screen.getByRole('radio', { name: 'Всички' }));
    await waitFor(() => expect(liveText()).toBe('Показани са 3 сайта.'), slow);

    await user.click(screen.getByRole('button', { name: 'Архивирай „Пекарна „Слънце““' }));
    await waitFor(() => expect(shownNames()).not.toContain('Пекарна „Слънце“'), slow);
    await waitFor(() => expect(liveText()).toMatch(/^„Пекарна „Слънце““ е в архива/), slow);
    expect(mockDb.listProjects(demo.id).map((project) => project.name)).toContain(
      'Пекарна „Слънце“',
    );

    await user.click(screen.getByRole('radio', { name: 'Архив' }));
    expect(shownNames()).toEqual(['Пекарна „Слънце“']);
    await user.click(screen.getByRole('button', { name: 'Върни „Пекарна „Слънце““ от архива' }));
    await waitFor(() => expect(screen.getByText('В архива няма сайтове.')).toBeVisible(), slow);
  });

  it('show the number of pages and a picture of the home page', async () => {
    loginAsDemo();
    renderApp('/projects');
    const blog = (await screen.findByRole('heading', { level: 2, name: 'Моят блог' })).closest(
      'li',
    );
    expect(blog).toHaveTextContent(/\d+ страниц/);
    expect(blog?.querySelector('.project-thumb')).toHaveAttribute('aria-hidden', 'true');
    expect(blog?.querySelectorAll('.site-part').length).toBeGreaterThan(0);
  });
});
