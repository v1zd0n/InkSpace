import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockDb } from '../../test/server';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { pageAddress } from './PagesMenu';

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
});
