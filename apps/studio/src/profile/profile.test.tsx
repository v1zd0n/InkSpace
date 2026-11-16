import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { signUp } from '../supabase/auth';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb, mockSupabase } from '../test/server';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

describe('my profile', () => {
  it('changes the name, the words about me and whether friends see me online', async () => {
    loginAsDemo();
    const { user } = renderApp('/profile');
    expect(await screen.findByRole('heading', { level: 1, name: 'Моят профил' })).toBeVisible();
    const details = screen.getByRole('region', { name: 'За вас' });

    const name = within(details).getByLabelText('Име');
    await user.clear(name);
    await user.type(name, 'Мария Демо');
    const bio = within(details).getByLabelText('Няколко думи за вас');
    await user.type(bio, 'Рисувам сайтове.');
    expect(bio).toHaveAccessibleDescription('16 от 160 знака. Виждат ги приятелите ви.');
    await user.click(within(details).getByLabelText('Показвай на приятелите, когато съм тук'));
    await user.click(within(details).getByRole('button', { name: 'Запази' }));

    await waitFor(() => expect(liveText()).toBe('Профилът е запазен.'));
    expect(mockSupabase.state.profiles.get(demoUserId)).toMatchObject({
      display_name: 'Мария Демо',
      bio: 'Рисувам сайтове.',
    });
    expect(mockSupabase.state.settings.get(demoUserId)?.show_online).toBe(false);
  });

  it('marks a username that is taken and focuses it', async () => {
    await signUp({
      name: 'Ана',
      username: 'ana',
      email: 'ana@primer.bg',
      password: 'dobra-parola',
    });
    loginAsDemo();
    const { user } = renderApp('/profile');
    const details = await screen.findByRole('region', { name: 'За вас' });

    const username = within(details).getByLabelText('Потребителско име');
    await user.clear(username);
    await user.type(username, 'ana');
    await user.click(within(details).getByRole('button', { name: 'Запази' }));

    await waitFor(() => expect(username).toHaveFocus());
    expect(username).toHaveAccessibleDescription(
      expect.stringContaining('Това потребителско име е заето.'),
    );
  });

  it('asks to type the username before the account is deleted for good', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/profile');
    const opener = await screen.findByRole('button', { name: 'Изтрий профила…' });
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Да изтрием ли профила завинаги?' });

    const confirm = within(dialog).getByLabelText(
      'За да потвърдите, напишете потребителското си име: demo',
    );
    await user.type(confirm, 'drug');
    await user.click(within(dialog).getByRole('button', { name: 'Изтрий завинаги' }));
    await waitFor(() => expect(confirm).toHaveFocus());
    expect(confirm).toHaveAccessibleDescription('Потребителското име не съвпада.');
    expect(mockSupabase.state.users.has(demoUserId)).toBe(true);

    await user.clear(confirm);
    await user.type(confirm, 'demo');
    await user.click(within(dialog).getByRole('button', { name: 'Изтрий завинаги' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(mockSupabase.state.users.has(demoUserId)).toBe(false);
    // Their sites on our server went first (DELETE /auth/me).
    expect(mockDb.listProjects(demoUserId)).toHaveLength(0);
    await waitFor(() => expect(liveText()).toBe('Профилът е изтрит.'));
  });
});

describe("someone's profile", () => {
  it('shows the name, username and words, and leads the person to edit their own', async () => {
    loginAsDemo();
    renderApp('/u/demo');
    expect(await screen.findByRole('heading', { level: 1, name: 'Демо потребител' })).toBeVisible();
    expect(screen.getByText('@demo')).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Това сте вие – променете профила си' }),
    ).toHaveAttribute('href', '/profile');
  });

  it('says when there is no such profile', async () => {
    loginAsDemo();
    renderApp('/u/nobody');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Няма такъв профил' }),
    ).toBeVisible();
  });
});
