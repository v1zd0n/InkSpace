import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { i18n } from '../i18n';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { asksForShortcuts, shortcutGroups, shortcutIds, shortcutsOf } from './shortcuts';

const press = (key: string, target: EventTarget | null, extra: Partial<KeyboardEvent> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  target,
  ...extra,
});

describe('the keyboard shortcuts', () => {
  it('has words for every key in both languages, and every key in one group', () => {
    for (const language of ['bg', 'en']) {
      const t = i18n.getFixedT(language);
      for (const id of shortcutIds) {
        expect(t(`editor.notebook.keys.${id}.keys` as never), `${language} ${id}`).not.toMatch(
          /editor\./,
        );
        expect(t(`editor.notebook.keys.${id}.does` as never), `${language} ${id}`).not.toMatch(
          /editor\./,
        );
      }
    }
    const grouped = shortcutGroups.flatMap((group) => shortcutsOf(group));
    expect([...grouped].sort()).toEqual([...shortcutIds].sort());
  });

  it('opens with ? but not while typing in a field or with Ctrl, Alt or Cmd', () => {
    const field = document.createElement('input');
    const area = document.createElement('textarea');
    const body = document.body;
    expect(asksForShortcuts(press('?', body))).toBe(true);
    expect(asksForShortcuts(press('?', field))).toBe(false);
    expect(asksForShortcuts(press('?', area))).toBe(false);
    expect(asksForShortcuts(press('?', body, { ctrlKey: true }))).toBe(false);
    expect(asksForShortcuts(press('/', body))).toBe(false);
  });

  it('shows every key by where it works, from ? or the top bar button', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const button = screen.getByRole('button', { name: 'Клавишни комбинации' });
    expect(button).toHaveAttribute('aria-keyshortcuts', '?');

    document.body.focus();
    await user.keyboard('?');
    const dialog = await screen.findByRole('dialog', { name: 'Клавишни комбинации' });
    await waitFor(() => expect(dialog).toHaveAttribute('open'));
    expect(within(dialog).getByRole('table', { name: 'Навсякъде в редактора' })).toBeVisible();
    expect(within(dialog).getByRole('table', { name: 'В „Рисунка“' })).toBeVisible();
    expect(within(dialog).getByRole('rowheader', { name: 'Alt + O' })).toBeInTheDocument();
    const close = within(dialog).getByRole('button', { name: 'Затвори' });
    expect(close).toHaveFocus();
    await user.click(close);
    expect(dialog).not.toHaveAttribute('open');
  });
});
