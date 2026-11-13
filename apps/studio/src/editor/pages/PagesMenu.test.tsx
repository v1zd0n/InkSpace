import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockDb } from '../../test/server';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { addressFor, pageAddress } from './PagesMenu';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

async function openEditor() {
  prepareAnnouncer();
  loginAsDemo();
  const rendered = renderApp('/p/demo-blog/edit?mode=blocks');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  return rendered;
}

describe('the pages of the site in the editor', () => {
  it('keeps the mode in the address of a page', () => {
    expect(pageAddress('p1', 'about', '?mode=sketch&page=home')).toBe(
      '/p/p1/edit?mode=sketch&page=about',
    );
  });

  it('adds a page that opens, joined to the others by the menu, and deletes it again', async () => {
    const { user } = await openEditor();
    const button = screen.getByRole('button', { name: /Страница: Блогът на Мария/ });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Блогът на Мария/ })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByRole('button', { name: 'Нова страница' }));
    const dialog = screen.getByRole('dialog', { name: 'Нова страница' });
    const name = within(dialog).getByRole('textbox', { name: 'Име на страницата' });
    expect(name).toHaveFocus();
    // An empty name is said, not sent.
    await user.click(within(dialog).getByRole('button', { name: 'Добави страницата' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Напишете име на страницата.');
    await user.type(name, 'За нас');
    expect(within(dialog).getByText('Адресът ще бъде /za-nas/')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Добави страницата' }));

    await screen.findByRole('button', { name: /Страница: За нас/ });
    await waitFor(() => expect(liveText()).toMatch(/„За нас“ е добавена/));
    // Every page's menu leads to the new page.
    const project = mockDb
      .listProjects(mockDb.sessionUser()!.id)
      .find((p) => p.name === 'Моят блог')!;
    const site = mockDb.getSite(mockDb.sessionUser()!.id, project.id)!;
    expect(site.pages.map((page) => page.slug)).toEqual(['', 'za-nas']);
    for (const { id } of site.pages) {
      const stored = mockDb.getPage(mockDb.sessionUser()!.id, project.id, id)!;
      const menu = stored.page.root.children.find((block) => block.type === 'navigation');
      expect(menu?.props.links, id).toMatch(/За нас \| \/za-nas\//);
    }

    // Deleting it asks first, then the home page opens.
    await user.click(screen.getByRole('button', { name: /Страница: За нас/ }));
    await user.click(screen.getByRole('button', { name: 'Изтрий страницата „За нас“' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Да изтрия ли страницата „За нас“?' });
    await user.click(within(confirm).getByRole('button', { name: 'Изтрий страницата' }));
    await screen.findByRole('button', { name: /Страница: Блогът на Мария/ });
    await waitFor(() => expect(liveText()).toMatch(/„За нас“ е изтрита/));
    expect(mockDb.getSite(mockDb.sessionUser()!.id, project.id)!.pages).toHaveLength(1);
  });

  it('closes the list with Escape and gives focus back to its button', async () => {
    const { user } = await openEditor();
    const button = screen.getByRole('button', { name: /Страница: Блогът на Мария/ });
    await user.click(button);
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveFocus();
    // The home page has no delete button.
    await user.click(button);
    expect(
      screen.queryByRole('button', { name: /Изтрий страницата „Блогът на Мария“/ }),
    ).toBeNull();
  });

  it('shows the address a title will give, the home page keeping /', () => {
    const pages = [
      { id: 'home', slug: '', title: 'Начало' },
      { id: 'a', slug: 'za-nas', title: 'За нас' },
    ];
    expect(addressFor('Екип', pages, null)).toBe('/ekip/');
    expect(addressFor('За нас', pages, null)).toBe('/za-nas-2/');
    expect(addressFor('За нас', pages, pages[1]!)).toBe('/za-nas/');
    expect(addressFor('Добре дошли', pages, pages[0]!)).toBe('/');
  });

  it('renames, moves and copies pages, each said, and every menu follows', async () => {
    const { user } = await openEditor();
    const me = mockDb.sessionUser()!;
    const project = mockDb.listProjects(me.id).find((p) => p.name === 'Моят блог')!;
    mockDb.createPage(me.id, project.id, 'За нас');
    mockDb.createPage(me.id, project.id, 'Контакти');
    const pagesNow = () => mockDb.getSite(me.id, project.id)!.pages.map((page) => page.title);
    // The editor shows the pages it loaded: open the home page again to see all three.
    await user.click(screen.getByRole('button', { name: /Страница: Блогът на Мария/ }));
    await user.click(screen.getByRole('button', { name: 'Нова страница' }));
    await user.type(screen.getByRole('textbox', { name: 'Име на страницата' }), 'Галерия');
    await user.click(screen.getByRole('button', { name: 'Добави страницата' }));
    await screen.findByRole('button', { name: /Страница: Галерия/ });
    expect(pagesNow()).toEqual(['Блогът на Мария', 'За нас', 'Контакти', 'Галерия']);

    // Rename "За нас".
    await user.click(screen.getByRole('button', { name: /Страница: Галерия/ }));
    await user.click(screen.getByRole('button', { name: 'Преименувай „За нас“' }));
    const rename = screen.getByRole('dialog', { name: 'Ново име на „За нас“' });
    const field = within(rename).getByRole('textbox', { name: 'Име на страницата' });
    expect(field).toHaveValue('За нас');
    await user.clear(field);
    await user.type(field, 'Екип');
    expect(within(rename).getByText('Адресът ще бъде /ekip/')).toBeInTheDocument();
    await user.click(within(rename).getByRole('button', { name: 'Запази името' }));
    await waitFor(() => expect(liveText()).toMatch(/„За нас“ вече се казва „Екип“/));
    expect(pagesNow()).toEqual(['Блогът на Мария', 'Екип', 'Контакти', 'Галерия']);

    // Move "Галерия" up: one place higher in the menu (the list opens again after the dialog).
    const pagesButton = screen.getByRole('button', { name: /Страница: Галерия/ });
    expect(pagesButton).toHaveFocus();
    await user.click(pagesButton);
    const up = await screen.findByRole('button', { name: 'Премести „Галерия“ нагоре в менюто' });
    await user.click(up);
    await waitFor(() => expect(liveText()).toMatch(/„Галерия“ е на място 3 от 4/));
    expect(pagesNow()).toEqual(['Блогът на Мария', 'Екип', 'Галерия', 'Контакти']);
    // The home page stays first: the page right under it cannot go up.
    expect(screen.getByRole('button', { name: 'Премести „Екип“ нагоре в менюто' })).toBeDisabled();

    // Copy "Контакти".
    await user.click(screen.getByRole('button', { name: 'Направи копие на „Контакти“' }));
    const copy = screen.getByRole('dialog', { name: 'Копие на „Контакти“' });
    expect(within(copy).getByRole('textbox', { name: 'Име на страницата' })).toHaveValue(
      'Копие на Контакти',
    );
    await user.click(within(copy).getByRole('button', { name: 'Направи копието' }));
    await screen.findByRole('button', { name: /Страница: Копие на Контакти/ });
    expect(pagesNow()).toHaveLength(5);
    const home = mockDb.getPage(
      me.id,
      project.id,
      mockDb.getSite(me.id, project.id)!.pages[0]!.id,
    )!;
    const menu = home.page.root.children.find((block) => block.type === 'navigation');
    expect(menu?.props.links).toBe(
      [
        'Блогът на Мария | /',
        'Екип | /ekip/',
        'Галерия | /galeria/',
        'Контакти | /kontakti/',
        'Копие на Контакти | /kopie-na-kontakti/',
      ].join('\n'),
    );
  });
});
