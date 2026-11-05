import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useAssistantStore } from '../editor/assistant/assistantStore';
import { demoUserId } from '../mocks/demoAccount';
import { signUp } from '../supabase/auth';
import { respondToRequest, sendFriendRequest } from '../supabase/friends';
import { closeRoom, createRoom, inviteToRoom, sendMessage } from '../supabase/rooms';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { mockSupabase } from '../test/server';
import { useRoom } from './roomSession';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** Ana, a friend of the demo account; the demo account is signed in after. */
async function anaAsFriend(): Promise<string> {
  const { user } = await signUp({
    name: 'Ана Иванова',
    username: 'ana',
    email: 'ana@primer.bg',
    password: 'dobra-parola',
  });
  await sendFriendRequest('demo');
  loginAsDemo();
  await respondToRequest(user.id, true);
  return user.id;
}

/** Ana's room, with the demo account invited to it; the demo account is signed in after. */
async function anasRoom(): Promise<{ roomId: string; anaId: string }> {
  const anaId = await anaAsFriend();
  loginAs(anaId);
  const room = await createRoom({ title: 'Нашата рисунка', width: 800, height: 600 });
  await inviteToRoom(room.id, [demoUserId]);
  await sendMessage(room.id, 'Ела да рисуваме!');
  loginAsDemo();
  return { roomId: room.id, anaId };
}

describe('"Заедно" in the editor', () => {
  it('starts a room, invites a friend, writes to them and ends it', async () => {
    const anaId = await anaAsFriend();
    const { user, router } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const launcher = screen.getByRole('button', { name: 'Рисувай заедно с приятели' });
    expect(launcher).toHaveAttribute('aria-expanded', 'false');

    await user.click(launcher);
    expect(launcher).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: 'Заедно' });
    expect(within(panel).getByRole('heading', { level: 2, name: 'Заедно' })).toHaveFocus();
    expect(within(panel).getByRole('textbox', { name: 'Име на стаята' })).toHaveValue(
      'Рисунка за „Моят блог“',
    );
    await user.click(within(panel).getByRole('button', { name: 'Започни' }));

    expect(
      await within(panel).findByRole('heading', { level: 2, name: 'Рисунка за „Моят блог“' }),
    ).toBeVisible();
    await waitFor(() => expect(liveText()).toBe('Влязохте в „Рисунка за „Моят блог““.'));
    // A reload comes back into the room.
    expect(router.state.location.search).toMatch(/[?&]room=/);
    expect(launcher).toHaveAccessibleName('Заедно: 1 човек в стаята');
    const people = within(panel).getByRole('region', { name: 'В стаята' });
    expect(within(people).getByText('Демо потребител (вие) (домакин)')).toBeVisible();

    // Inviting: the friend (whether online is in the description), then them among the people.
    const invite = within(panel).getByRole('region', { name: 'Покани приятели' });
    const ana = within(invite).getByRole('checkbox', { name: 'Ана Иванова' });
    expect(ana).toHaveAccessibleDescription('Не е на линия');
    await user.click(ana);
    await user.click(within(invite).getByRole('button', { name: 'Покани избраните' }));
    await waitFor(() => expect(liveText()).toBe('Поканихте Ана Иванова.'));
    expect(within(people).getByText('Поканен')).toBeVisible();
    expect(within(panel).getByText('Всички приятели са поканени.')).toBeVisible();
    loginAs(anaId);
    expect(mockSupabase.state.friends.notifications.at(-1)).toMatchObject({
      userId: anaId,
      kind: 'room_invite',
    });
    loginAsDemo();

    // The chat.
    const chat = within(panel).getByRole('region', { name: 'Чат' });
    expect(within(chat).getByText('Още няма съобщения.')).toBeVisible();
    await user.type(within(chat).getByRole('textbox', { name: 'Съобщение' }), 'Здрасти, Ана!');
    await user.click(within(chat).getByRole('button', { name: 'Изпрати' }));
    const log = within(chat).getByRole('list', { name: 'Чат' });
    expect(await within(log).findByText('Здрасти, Ана!')).toBeVisible();
    expect(within(chat).getByRole('textbox', { name: 'Съобщение' })).toHaveValue('');

    // Escape closes the panel back to its button; the room goes on.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Рисунка за „Моят блог“' })).toBeNull();
    expect(launcher).toHaveFocus();
    expect(useRoom.getState().phase).toBe('live');

    await user.click(launcher);
    const again = screen.getByRole('region', { name: 'Рисунка за „Моят блог“' });
    await user.click(within(again).getByRole('button', { name: 'Край на рисуването' }));
    await waitFor(() => expect(liveText()).toBe('Приключихте рисуването заедно.'));
    expect(within(again).getByText('Приключихте рисуването заедно.')).toBeVisible();
    // Another room can be started.
    expect(within(again).getByRole('button', { name: 'Започни' })).toBeVisible();
  });

  it('closes with its button, back to the button, and gives way to the assistant', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const launcher = screen.getByRole('button', { name: 'Рисувай заедно с приятели' });
    await user.click(launcher);
    await user.click(screen.getByRole('button', { name: 'Затвори „Заедно“' }));
    expect(screen.queryByRole('region', { name: 'Заедно' })).toBeNull();
    expect(launcher).toHaveFocus();

    await user.click(launcher);
    expect(screen.getByRole('region', { name: 'Заедно' })).toBeVisible();
    // The assistant opens (by voice, say): it takes the same place.
    act(() => useAssistantStore.getState().setOpen(true));
    expect(screen.queryByRole('region', { name: 'Заедно' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Асистент' })).toBeVisible();
  });
});

describe("a friend's room", () => {
  it('comes in from the invitation in the bell', async () => {
    const { roomId } = await anasRoom();
    const { user, router } = renderApp('/projects');
    await user.click(await screen.findByRole('button', { name: 'Известия, 1 ново' }));
    const dialog = screen.getByRole('dialog', { name: 'Известия' });
    expect(within(dialog).getByText('Ана Иванова ви кани да рисувате заедно.')).toBeVisible();
    await user.click(within(dialog).getByRole('link', { name: 'Влез в „Нашата рисунка“' }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/rooms/${roomId}`));
    expect(await screen.findByRole('heading', { level: 1, name: 'Нашата рисунка' })).toBeVisible();
  });

  it('shows the room with its people and chat, and leaves it', async () => {
    const { roomId, anaId } = await anasRoom();
    const { user } = renderApp(`/rooms/${roomId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Нашата рисунка' })).toBeVisible();
    expect(screen.getByText('Домакин: Ана Иванова')).toBeVisible();
    await waitFor(() => expect(useRoom.getState().phase).toBe('live'));
    const people = screen.getByRole('region', { name: 'В стаята' });
    expect(within(people).getByText('Ана Иванова (домакин)')).toBeVisible();
    // Ana is not here now (her browser is not in the room).
    expect(within(people).getByText('Не е тук')).toBeVisible();
    // A guest does not invite.
    expect(screen.queryByRole('region', { name: 'Покани приятели' })).toBeNull();
    const chat = screen.getByRole('region', { name: 'Чат' });
    expect(within(chat).getByText('Ела да рисуваме!')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Излез от стаята' }));
    await waitFor(() => expect(liveText()).toBe('Излязохте от стаята.'));
    expect(screen.getByRole('link', { name: 'Всички приятели' })).toHaveAttribute(
      'href',
      '/friends',
    );
    loginAs(anaId);
    expect(
      [...mockSupabase.state.rooms.members.values()].find((item) => item.userId === demoUserId)
        ?.status,
    ).toBe('left');
  });

  it('says why one cannot come in', async () => {
    const { roomId, anaId } = await anasRoom();
    loginAs(anaId);
    await closeRoom(roomId);
    loginAsDemo();
    renderApp(`/rooms/${roomId}`);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Тази стая я няма или вече е затворена.',
    );
  });
});
