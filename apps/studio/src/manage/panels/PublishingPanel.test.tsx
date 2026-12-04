import { prepareAnnouncer } from '@ssb/a11y';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
import { mockDb } from '../../test/server';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('taking the site offline', () => {
  it('asks first, takes it offline, keeps the history and comes back with publishing', async () => {
    prepareAnnouncer();
    const demo = loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/publishing');

    const takeDown = await screen.findByRole('button', { name: 'Свали сайта от интернет' });
    await user.click(takeDown);
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Да се свали ли сайтът от интернет?',
    });
    expect(within(dialog).getByText(/https:\/\/demo-blog\.example/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Свали сайта от интернет' }));

    await waitFor(() =>
      expect(liveText()).toBe(
        'Сайтът е свален от интернет. Можете да го публикувате пак по всяко време.',
      ),
    );
    expect(
      await screen.findByText(
        'Сайтът не е онлайн. Публикувайте го или върнете версия от историята.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Свали сайта от интернет' })).toBeNull();
    expect(screen.queryByText('Онлайн', { selector: '.badge' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Върни тази версия от / })).toHaveLength(3);
    expect(mockDb.findProject(demo.id, 'demo-blog')).toMatchObject({ url: null });

    await user.click(screen.getByRole('button', { name: 'Публикувай сега' }));
    expect(
      await screen.findByRole('button', { name: 'Свали сайта от интернет' }, { timeout: 5000 }),
    ).toBeVisible();
  });

  it('leaves the site online when the question is cancelled', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/manage/publishing');
    await user.click(await screen.findByRole('button', { name: 'Свали сайта от интернет' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Да се свали ли сайтът от интернет?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Отказ' }));
    expect(screen.getByRole('button', { name: 'Свали сайта от интернет' })).toHaveFocus();
    expect(screen.getByText('Онлайн', { selector: '.badge' })).toBeVisible();
  });
});
