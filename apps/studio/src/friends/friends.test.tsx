import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { signUp } from '../supabase/auth';
import { createInvite, sendFriendRequest } from '../supabase/friends';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { mockSupabase } from '../test/server';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** Ana's account (she stays signed in until another sign-in). */
async function ana(): Promise<string> {
  const account = await signUp({
    name: 'Ана Иванова',
    username: 'ana',
    email: 'ana@primer.bg',
    password: 'dobra-parola',
  });
  return account.user.id;
}

describe('the friends page', () => {
  it('finds someone and asks them to be friends, then can take it back', async () => {
    await ana();
    loginAsDemo();
    const { user } = renderApp('/friends?q=an');
    expect(await screen.findByRole('heading', { level: 1, name: 'Приятели' })).toBeVisible();
    const found = await screen.findByRole('list', { name: 'Намерени хора' });
    expect(within(found).getByRole('link', { name: 'Ана Иванова' })).toHaveAttribute(
      'href',
      '/u/ana',
    );

    await user.click(within(found).getByRole('button', { name: 'Добави Ана Иванова за приятел' }));
    await waitFor(() =>
      expect(liveText()).toBe('Изпратихте покана за приятелство на Ана Иванова.'),
    );
    const sent = await screen.findByRole('list', { name: 'Изпратени покани' });
    await user.click(within(sent).getByRole('button', { name: 'Отмени поканата до Ана Иванова' }));
    await waitFor(() => expect(liveText()).toBe('Отменихте поканата до Ана Иванова.'));
    expect(mockSupabase.state.friends.requests.size).toBe(0);
  });

  it('accepts a request and shows the new friend, and whether they are online', async () => {
    await ana();
    await sendFriendRequest('demo');
    loginAsDemo();
    const { user } = renderApp('/friends');

    const incoming = await screen.findByRole('list', { name: 'Получени покани' });
    await user.click(
      within(incoming).getByRole('button', { name: 'Приеми поканата на Ана Иванова' }),
    );
    await waitFor(() => expect(liveText()).toBe('Вече сте приятели с Ана Иванова.'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Приятели (1)' })).toBeVisible();
    const friends = screen.getByRole('list', { name: 'Вашите приятели' });
    expect(within(friends).getByText('Не е на линия')).toBeVisible();
  });

  it('makes an invite link that makes friends of whoever opens it', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/friends');
    await user.click(await screen.findByRole('button', { name: 'Създай линк' }));
    const link = await screen.findByLabelText('Линк за покана');
    await waitFor(() => expect(link).toHaveFocus());
    const url = new URL((link as HTMLInputElement).value);
    expect(url.pathname).toMatch(/^\/invite\/[a-f0-9]{10}$/);
    router.dispose();

    const anaId = await ana();
    const invited = renderApp(url.pathname);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Демо потребител ви кани за приятел' }),
    ).toBeVisible();
    await invited.user.click(screen.getByRole('button', { name: 'Приеми поканата' }));
    await waitFor(() => expect(invited.router.state.location.pathname).toBe('/friends'));
    expect(mockSupabase.state.friends.friendships.size).toBe(1);
    expect([...mockSupabase.state.friends.friendships.keys()][0]?.split('|').sort()).toEqual(
      [anaId, demoUserId].sort(),
    );
  });

  it('shows who invites before signing in, with the way to an account and back', async () => {
    loginAsDemo();
    const { code } = await createInvite();
    window.localStorage.clear();
    renderApp(`/invite/${code}`);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Демо потребител ви кани за приятел' }),
    ).toBeVisible();
    const back = `redirectTo=${encodeURIComponent(`/invite/${code}`)}`;
    expect(screen.getByRole('link', { name: 'Създайте профил' })).toHaveAttribute(
      'href',
      `/register?${back}`,
    );
    expect(screen.getByRole('link', { name: 'Вход' })).toHaveAttribute('href', `/login?${back}`);
  });
});

describe('notifications', () => {
  it('counts the new ones in the name of the bell and answers a request from there', async () => {
    const anaId = await ana();
    await sendFriendRequest('demo');
    loginAsDemo();
    const { user } = renderApp('/projects');

    const bell = await screen.findByRole('button', { name: 'Известия, 1 ново' });
    await user.click(bell);
    const dialog = screen.getByRole('dialog', { name: 'Известия' });
    expect(within(dialog).getByText('Ана Иванова иска да сте приятели.')).toBeVisible();
    // Opening marks them read.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Известия' })).toBeVisible());

    await user.click(
      within(dialog).getByRole('button', { name: 'Приеми поканата на Ана Иванова' }),
    );
    await waitFor(() => expect(liveText()).toBe('Вече сте приятели с Ана Иванова.'));
    loginAs(anaId);
    expect(mockSupabase.state.friends.notifications.at(-1)).toMatchObject({
      userId: anaId,
      kind: 'friend_accepted',
    });
  });
});

describe("friendship on someone's profile", () => {
  it('asks to be friends, and blocks', async () => {
    await ana();
    loginAsDemo();
    const { user } = renderApp('/u/ana');
    await user.click(await screen.findByRole('button', { name: 'Добави Ана Иванова за приятел' }));
    expect(await screen.findByText('Поканата е изпратена')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Блокирай Ана Иванова' }));
    await waitFor(() => expect(liveText()).toBe('Блокирахте Ана Иванова.'));
    expect(await screen.findByRole('button', { name: 'Отблокирай Ана Иванова' })).toBeVisible();
  });
});
