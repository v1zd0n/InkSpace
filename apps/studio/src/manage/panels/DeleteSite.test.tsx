import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
import { mockDb } from '../../test/server';
import { nameMatches } from './DeleteSite';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('deleting the site', () => {
  it('matches the name without caring about spaces around it or capitals', () => {
    expect(nameMatches('  моят БЛОГ ', 'Моят блог')).toBe(true);
    expect(nameMatches('Моят', 'Моят блог')).toBe(false);
  });

  it('asks for the site name first, then deletes it for good and opens the projects', async () => {
    prepareAnnouncer();
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/advanced');
    await user.click(await screen.findByRole('button', { name: 'Изтрий сайта…' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Да изтрия ли „Моят блог“ завинаги?' });
    const field = within(dialog).getByRole('textbox', {
      name: 'За потвърждение напишете името на сайта: Моят блог',
    });
    expect(field).toHaveFocus();
    const confirm = within(dialog).getByRole('button', { name: 'Изтрий завинаги' });
    expect(confirm).toBeDisabled();
    await user.type(field, 'Моят');
    expect(confirm).toBeDisabled();
    await user.type(field, ' блог');
    expect(confirm).toBeEnabled();
    expect(within(dialog).getByText('Името съвпада. Можете да изтриете сайта.')).toBeVisible();

    await user.click(confirm);
    await screen.findByRole('heading', { level: 1, name: 'Моите проекти' });
    await waitFor(() => expect(liveText()).toBe('Сайтът „Моят блог“ е изтрит.'));
    const me = mockDb.sessionUser()!;
    expect(mockDb.listProjects(me.id).some((project) => project.name === 'Моят блог')).toBe(false);
  });

  it('closes with Escape (cancel) and nothing is deleted', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/advanced');
    const open = await screen.findByRole('button', { name: 'Изтрий сайта…' });
    await user.click(open);
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveAttribute('open');
    // Escape: the browser sends "cancel" to the dialog.
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
    expect(open).toHaveFocus();
    const me = mockDb.sessionUser()!;
    expect(mockDb.listProjects(me.id).some((project) => project.name === 'Моят блог')).toBe(true);
  });
});
