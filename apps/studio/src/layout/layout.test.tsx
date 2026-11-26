import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { initials } from './DeskMenu';

describe('layouts', () => {
  it('make the skip link the first stop of the Tab key', async () => {
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { level: 1, name: 'Вход' });

    await user.tab();

    expect(screen.getByRole('link', { name: 'Към основното съдържание' })).toHaveFocus();
  });

  it('show "page not found" for unknown addresses', async () => {
    renderApp('/no-such-page');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Страницата не е намерена' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Страницата не е намерена · InkSpace'));
  });

  it('switch every text to English, including the page title', async () => {
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { level: 1, name: 'Вход' });

    await user.click(screen.getByRole('button', { name: 'Меню на страницата' }));
    const menu = screen.getByRole('dialog', { name: 'Меню' });
    await user.selectOptions(within(menu).getByLabelText('Език'), 'en');

    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Log in · InkSpace'));
    expect(document.documentElement.lang).toBe('en');
  });

  it('close the menu with a click beside it, but not when text in it is selected', async () => {
    const { user } = renderApp('/login');
    await screen.findByRole('heading', { level: 1, name: 'Вход' });
    const pad = screen.getByRole('button', { name: 'Меню на страницата' });

    await user.click(pad);
    const menu = screen.getByRole('dialog', { name: 'Меню' });
    // Pressed in the menu and let go beside it: it stays open.
    fireEvent.pointerDown(within(menu).getByRole('heading', { name: 'Меню' }));
    fireEvent.click(menu);
    expect(menu).toHaveAttribute('open');

    // Pressed and let go beside it, on the dimmed page: it closes, focus back on the pad.
    fireEvent.pointerDown(menu);
    fireEvent.click(menu);
    await waitFor(() => expect(menu).not.toHaveAttribute('open'));
    expect(pad).toHaveFocus();
  });

  it('show who is logged in, in the menu', async () => {
    loginAsDemo();
    const { user } = renderApp('/projects');

    const header = await screen.findByRole('banner');
    await user.click(within(header).getByRole('button', { name: 'Меню на страницата' }));
    expect(
      within(screen.getByRole('dialog', { name: 'Меню' })).getByText(
        'Влезли сте като Демо потребител',
      ),
    ).toBeInTheDocument();
  });
});

describe('wizard', () => {
  it('has its own page', async () => {
    loginAsDemo();
    renderApp('/new');

    expect(await screen.findByRole('heading', { level: 1, name: 'Нов сайт' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Нов сайт · InkSpace'));
  });
});

describe('management', () => {
  it('shows the overview of the project', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/manage');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Управление на „Моят блог“' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Преглед – Моят блог – управление · InkSpace'));
    expect(screen.getByRole('heading', { level: 2, name: 'Преглед' })).toBeInTheDocument();

    const projectNav = screen.getByRole('navigation', { name: 'Проект' });
    expect(within(projectNav).getByRole('link', { name: 'Управление' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('initials', () => {
  it('takes the first letters of the first and the last name', () => {
    expect(initials('Демо потребител')).toBe('ДП');
    expect(initials('  Мария  Иванова Петрова ')).toBe('МП');
  });

  it('takes one letter of a single name and nothing of an empty one', () => {
    expect(initials('мария')).toBe('М');
    expect(initials('   ')).toBe('');
  });
});
