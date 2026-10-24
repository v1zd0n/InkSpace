import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { i18n } from '../i18n';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { postState } from './BlogPage';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const t = i18n.t.bind(i18n);

describe('the blog of a project', () => {
  it('lists the posts with their state, categories and last change', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/blog');

    const table = await screen.findByRole('table', {
      name: 'Публикации в блога с тяхното състояние, категории и последна промяна',
    });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual([
      'Тракийски съкровища',
      'Музеят на тютюна',
      'Римският стадион',
    ]);
    expect(within(rows[1]!).getByText(/^Насрочена за 1 март 2027 г\./)).toBeInTheDocument();
    expect(within(rows[2]!).getByText(/^Публикувана на 12 септември 2026 г\./)).toBeInTheDocument();
    expect(within(rows[2]!).getByText('Пловдив, Античност')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('Чернова')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('link', { name: 'Тракийски съкровища' })).toHaveAttribute(
      'href',
      '/p/demo-blog/blog/post-treasures',
    );
    await waitFor(() => expect(document.title).toBe('Блог – Моят блог · Sketch Site Builder'));

    const nav = screen.getByRole('navigation', { name: 'Проект' });
    expect(within(nav).getByRole('link', { name: 'Блог' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the posts of one state, and says how many', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/blog');

    const filter = await screen.findByRole('group', { name: 'Покажи' });
    await user.click(within(filter).getByRole('radio', { name: 'Насрочени (1)' }));
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(2);
    expect(within(table).getByRole('rowheader')).toHaveTextContent('Музеят на тютюна');
    await waitFor(() => expect(liveText()).toBe('Показана е 1 публикация.'));

    await user.click(within(filter).getByRole('radio', { name: 'Всички (3)' }));
    expect(within(table).getAllByRole('row')).toHaveLength(4);
  });

  it('starts a new post and opens it in the editor', async () => {
    loginAsDemo();
    const { router, user } = renderApp('/p/demo-blog/blog');

    await user.click(await screen.findByRole('button', { name: 'Нова публикация' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Публикация в блога' }));
    expect(router.state.location.pathname).toMatch(/^\/p\/demo-blog\/blog\/post-/);
    expect(await screen.findByRole('textbox', { name: 'Заглавие на публикацията' })).toHaveValue(
      'Нова публикация',
    );
  });

  it('deletes a post after asking, and the focus goes to the post in its place', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/blog');

    await user.click(await screen.findByRole('button', { name: 'Изтрий „Музеят на тютюна“' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Да изтрия ли „Музеят на тютюна“?' });
    await user.click(within(dialog).getByRole('button', { name: 'Изтрий публикацията' }));

    await waitFor(() => expect(screen.queryByText('Музеят на тютюна')).toBeNull());
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Римският стадион' })).toHaveFocus(),
    );
    await waitFor(() => expect(liveText()).toBe('Изтрито: „Музеят на тютюна“.'));
  });

  it('says when a site has no posts yet', async () => {
    loginAsDemo();
    renderApp('/p/demo-bakery/blog');
    expect(
      await screen.findByText('Още няма публикации. Започнете с първата.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('writes the state of a post in words, with the date', () => {
    expect(postState({ status: 'draft', publishAt: null, publishedAt: null }, t, 'bg')).toBe(
      'Чернова',
    );
    // The hour depends on the time zone: "в 10:00" in Sofia, "в 8:00" in UTC.
    expect(
      postState(
        { status: 'scheduled', publishAt: '2027-03-01T08:00:00.000Z', publishedAt: null },
        t,
        'bg',
      ),
    ).toMatch(/^Насрочена за 1 март 2027 г\. в \d{1,2}:00$/);
  });
});
