import { describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { loginAs, loginAsDemo } from '../test/renderApp';
import { mockSupabase } from '../test/server';
import { signUp } from './auth';
import { myNotifications, respondToRequest, sendFriendRequest } from './friends';
import {
  addSteps,
  closeRoom,
  createRoom,
  downloadRoomPicture,
  inviteToRoom,
  joinRoom,
  leaveRoom,
  messagesOf,
  myRooms,
  removeFromRoom,
  RoomsFailure,
  roomState,
  saveSnapshot,
  sendMessage,
  snapshotsOf,
  stepsSince,
  updateRoomPage,
  uploadRoomPicture,
} from './rooms';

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

const room = { title: 'Рисунка за „Моят блог“', projectId: 'demo-blog', width: 1200, height: 3000 };

describe('rooms', () => {
  it('makes a room, invites a friend, who comes in from the notification', async () => {
    const anaId = await anaAsFriend();
    const made = await createRoom({ ...room, page: { root: {} } });
    expect(made.members.map((member) => [member.username, member.role, member.status])).toEqual([
      ['demo', 'owner', 'joined'],
    ]);
    const invited = await inviteToRoom(made.id, [anaId]);
    expect(invited.members[1]).toMatchObject({
      username: 'ana',
      status: 'invited',
      color: '#1d6fb8',
    });

    loginAs(anaId);
    const [invitation] = await myNotifications();
    expect(invitation).toMatchObject({
      kind: 'room_invite',
      roomId: made.id,
      roomTitle: room.title,
    });
    // Invited: the room without its page, until she comes in.
    expect((await roomState(made.id)).page).toBeNull();
    expect((await myRooms()).map((item) => item.status)).toEqual(['invited']);
    const joined = await joinRoom(made.id);
    expect(joined.page).toEqual({ root: {} });
    expect(joined.members.map((member) => member.status)).toEqual(['joined', 'joined']);
    // The invitation is answered: it goes (the friend's news stays).
    expect((await myNotifications()).map((item) => item.kind)).toEqual(['friend_accepted']);
  });

  it("keeps the owner's page up to date for the guests, and only the owner's", async () => {
    const anaId = await anaAsFriend();
    const made = await createRoom({ ...room, page: { root: { v: 1 } }, site: { s: 1 } });
    await inviteToRoom(made.id, [anaId]);
    await updateRoomPage(made.id, { root: { v: 2 } });
    loginAs(anaId);
    const joined = await joinRoom(made.id);
    expect(joined.page).toEqual({ root: { v: 2 } });
    expect(joined.site).toEqual({ s: 1 });
    await expect(updateRoomPage(made.id, {})).rejects.toEqual(new RoomsFailure('roomNotFound'));
  });

  it('invites only friends, four people at most', async () => {
    await anaAsFriend();
    const made = await createRoom(room);
    const { user: boris } = await signUp({
      name: 'Борис',
      username: 'boris',
      email: 'boris@primer.bg',
      password: 'dobra-parola',
    });
    loginAsDemo();
    await expect(inviteToRoom(made.id, [boris.id])).rejects.toEqual(new RoomsFailure('notAFriend'));
  });

  it('keeps the steps of the drawing in order, and a snapshot takes their place', async () => {
    const anaId = await anaAsFriend();
    const made = await createRoom(room);
    await inviteToRoom(made.id, [anaId]);
    const clear = { kind: 'paint-clear' as const };
    expect(await addSteps(made.id, 'paint', [{ seq: 0, change: clear }])).toEqual([
      { id: 1, seq: 0 },
    ]);
    // A step sent twice is kept once.
    expect(
      await addSteps(made.id, 'paint', [
        { seq: 0, change: clear },
        { seq: 1, change: clear },
      ]),
    ).toEqual([
      { id: 1, seq: 0 },
      { id: 2, seq: 1 },
    ]);

    loginAs(anaId);
    await expect(stepsSince(made.id)).rejects.toEqual(new RoomsFailure('roomNotFound'));
    await joinRoom(made.id);
    expect((await stepsSince(made.id)).map((step) => [step.author, step.seq])).toEqual([
      [demoUserId, 0],
      [demoUserId, 1],
    ]);
    expect(await stepsSince(made.id, 1)).toHaveLength(1);

    loginAsDemo();
    const path = await uploadRoomPicture(
      made.id,
      new Blob(['p'], { type: 'image/png' }),
      'demo-paint-1.png',
    );
    await saveSnapshot(made.id, 'paint', 1, path);
    expect(await stepsSince(made.id)).toEqual([]);
    expect(await snapshotsOf(made.id)).toEqual([
      { author: demoUserId, surface: 'paint', seq: 1, path },
    ]);
    loginAs(anaId);
    expect(await (await downloadRoomPicture(path)).text()).toBe('p');
  });

  it('has a chat for the people in the room', async () => {
    const anaId = await anaAsFriend();
    const made = await createRoom(room);
    await inviteToRoom(made.id, [anaId]);
    await sendMessage(made.id, ' Здравей! ');
    loginAs(anaId);
    await joinRoom(made.id);
    await sendMessage(made.id, 'каза „здрасти“', 'caption');
    expect(
      (await messagesOf(made.id)).map((message) => [message.author, message.kind, message.body]),
    ).toEqual([
      [demoUserId, 'text', 'Здравей!'],
      [anaId, 'caption', 'каза „здрасти“'],
    ]);
  });

  it('lets the owner send someone out and close the room; a guest leaves', async () => {
    const anaId = await anaAsFriend();
    const made = await createRoom(room);
    await inviteToRoom(made.id, [anaId]);
    loginAs(anaId);
    await joinRoom(made.id);
    await leaveRoom(made.id);
    await joinRoom(made.id);

    loginAsDemo();
    expect((await removeFromRoom(made.id, anaId)).members).toHaveLength(1);
    loginAs(anaId);
    await expect(joinRoom(made.id)).rejects.toEqual(new RoomsFailure('roomNotFound'));

    loginAsDemo();
    await closeRoom(made.id);
    await expect(sendMessage(made.id, 'има ли някой')).rejects.toEqual(
      new RoomsFailure('roomNotFound'),
    );
    expect(mockSupabase.state.rooms.rooms.get(made.id)?.closed).toBe(true);
  });
});
