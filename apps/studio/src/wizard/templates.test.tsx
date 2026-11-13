import { prepareAnnouncer } from '@ssb/a11y';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb } from '../test/server';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('templates of one’s own', () => {
  it('are saved from a site, listed in "Нов сайт" and give new sites', async () => {
    prepareAnnouncer();
    const demo = loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/advanced');

    const part = await screen.findByRole('region', { name: 'Шаблон от този сайт' });
    await user.click(within(part).getByRole('button', { name: 'Запази като шаблон…' }));
    const dialog = screen.getByRole('dialog', { name: 'Запази като шаблон' });
    const field = within(dialog).getByRole('textbox', { name: 'Име на шаблона' });
    expect(field).toHaveFocus();
    await user.clear(field);
    await user.click(within(dialog).getByRole('button', { name: 'Запази шаблона' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Напишете име на шаблона.');
    await user.type(field, 'Моят блог за музеи');
    await user.click(within(dialog).getByRole('button', { name: 'Запази шаблона' }));
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
    await waitFor(() => expect(liveText()).toBe('Шаблонът „Моят блог за музеи“ е запазен.'));
    expect(within(part).getByRole('button', { name: 'Запази като шаблон…' })).toHaveFocus();
    // A template is not one of the projects.
    expect(mockDb.listProjects(demo.id).map((project) => project.name)).not.toContain(
      'Моят блог за музеи',
    );

    await user.click(within(part).getByRole('link', { name: 'Към „Нов сайт“' }));
    const mine = await screen.findByRole('region', { name: 'Моите шаблони' });
    const use = within(mine).getByRole('button', { name: /^Нов сайт от „Моят блог за музеи“/ });
    expect(use).toHaveTextContent(/страниц/);
    await user.click(use);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Моят блог за музеи/ }),
    ).toBeInTheDocument();
    expect(mockDb.listProjects(demo.id).map((project) => project.name)).toContain(
      'Моят блог за музеи',
    );
  });

  it('are deleted after asking, and the list goes when none is left', async () => {
    prepareAnnouncer();
    const demo = loginAsDemo();
    mockDb.saveTemplate(demo.id, 'demo-blog', 'Стар шаблон');
    const { user } = renderApp('/new');
    const mine = await screen.findByRole('region', { name: 'Моите шаблони' });
    await user.click(within(mine).getByRole('button', { name: 'Изтрий шаблона „Стар шаблон“' }));
    const confirm = screen.getByRole('alertdialog', {
      name: 'Да се изтрие ли шаблонът „Стар шаблон“?',
    });
    // Escape asks nothing more (happy-dom does not fire "cancel" by itself).
    fireEvent(confirm, new Event('cancel', { cancelable: true }));
    expect(mockDb.listTemplates(demo.id)).toHaveLength(1);

    await user.click(within(mine).getByRole('button', { name: 'Изтрий шаблона „Стар шаблон“' }));
    await user.click(screen.getByRole('button', { name: 'Изтрий шаблона' }));
    await waitFor(() => expect(liveText()).toBe('Шаблонът „Стар шаблон“ е изтрит.'));
    expect(screen.queryByRole('region', { name: 'Моите шаблони' })).toBeNull();
    expect(mockDb.listTemplates(demo.id)).toEqual([]);
  });

  it('show nothing in "Нов сайт" while there are none', async () => {
    loginAsDemo();
    renderApp('/new');
    expect(await screen.findByRole('heading', { level: 1, name: 'Нов сайт' })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Моите шаблони' })).toBeNull();
  });
});
