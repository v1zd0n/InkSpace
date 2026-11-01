import { describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { loginAs, loginAsDemo } from '../test/renderApp';
import { signUp } from './auth';
import {
  acceptInvite,
  blockPerson,
  cancelRequest,
  createInvite,
  FriendsFailure,
  heartbeat,
  inviteInfo,
  markNotificationsRead,
  myBlocked,
  myFriendRequests,
  myFriends,
  myNotifications,
  removeFriend,
  respondToRequest,
  searchPeople,
  sendFriendRequest,
  unblockPerson,
} from './friends';
import { saveProfile } from './profile';

/** Ana's account, signed in (the demo account is there too). */
async function ana() {
  const account = await signUp({
    name: 'Ана Иванова',
    username: 'ana',
    email: 'ana@primer.bg',
    password: 'dobra-parola',
  });
  return account.user.id;
}

describe('friends', () => {
  it('asks to be friends, tells the other one, and makes them friends when they say yes', async () => {
    const anaId = await ana();
    expect(await sendFriendRequest('demo')).toBe('sent');
    expect((await myFriendRequests()).outgoing.map((person) => person.username)).toEqual(['demo']);

    loginAsDemo();
    const [request] = await myNotifications();
    expect(request).toMatchObject({ kind: 'friend_request', read: false });
    expect(request?.actor?.displayName).toBe('Ана Иванова');
    expect((await myFriendRequests()).incoming.map((person) => person.id)).toEqual([anaId]);
    expect(await respondToRequest(anaId, true)).toBe('friend');
    expect((await myFriends()).map((friend) => friend.username)).toEqual(['ana']);
    // The request is answered: its notification goes.
    expect(await myNotifications()).toEqual([]);

    loginAs(anaId);
    expect((await myNotifications())[0]?.kind).toBe('friend_accepted');
    expect((await myFriends()).map((friend) => friend.id)).toEqual([demoUserId]);
  });

  it('makes friends at once when the other one asked first, and takes a request back', async () => {
    const anaId = await ana();
    await sendFriendRequest('demo');
    loginAsDemo();
    expect(await sendFriendRequest('ANA')).toBe('friend');
    expect(await removeFriend(anaId)).toBe('none');

    expect(await sendFriendRequest('ana')).toBe('sent');
    expect(await cancelRequest(anaId)).toBe('none');
    loginAs(anaId);
    expect(await myNotifications()).toHaveLength(1);
    expect((await myNotifications())[0]?.kind).toBe('friend_accepted');
  });

  it('finds people by the start of their username or a part of their name', async () => {
    await ana();
    loginAsDemo();
    expect((await searchPeople('an')).map((person) => person.username)).toEqual(['ana']);
    expect((await searchPeople('иван'))[0]).toMatchObject({ username: 'ana', relation: 'none' });
    expect(await searchPeople('a')).toEqual([]);
    // Never oneself.
    expect(await searchPeople('demo')).toEqual([]);
  });

  it('keeps blocked people apart', async () => {
    const anaId = await ana();
    loginAsDemo();
    expect(await blockPerson(anaId)).toBe('blocked');
    expect((await myBlocked()).map((person) => person.username)).toEqual(['ana']);
    loginAs(anaId);
    expect(await searchPeople('dem')).toEqual([]);
    await expect(sendFriendRequest('demo')).rejects.toEqual(new FriendsFailure('personNotFound'));
    loginAsDemo();
    expect(await unblockPerson(anaId)).toBe('none');
  });

  it('makes friends with an invite link, which anyone can see first', async () => {
    const anaId = await ana();
    const { code } = await createInvite();
    await expect(acceptInvite(code)).rejects.toEqual(new FriendsFailure('ownInvite'));

    window.localStorage.clear();
    expect(await inviteInfo(code)).toEqual({
      inviter: { username: 'ana', displayName: 'Ана Иванова', avatarPath: null },
      expired: false,
    });
    expect(await inviteInfo('nothing123')).toBeNull();

    loginAsDemo();
    expect(await acceptInvite(code)).toMatchObject({ id: anaId, username: 'ana' });
    expect((await myFriends()).map((friend) => friend.id)).toEqual([anaId]);
    await expect(acceptInvite('0000000000')).rejects.toEqual(new FriendsFailure('inviteNotFound'));
  });

  it('shows friends online for a while after they were here, if they let them', async () => {
    const anaId = await ana();
    await sendFriendRequest('demo');
    loginAsDemo();
    await respondToRequest(anaId, true);
    expect((await myFriends())[0]?.online).toBe(false);

    loginAs(anaId);
    await heartbeat();
    loginAsDemo();
    expect((await myFriends())[0]?.online).toBe(true);

    loginAs(anaId);
    await saveProfile({ showOnline: false });
    loginAsDemo();
    expect((await myFriends())[0]?.online).toBe(false);
  });

  it('marks notifications read', async () => {
    await ana();
    await sendFriendRequest('demo');
    loginAsDemo();
    await markNotificationsRead();
    expect((await myNotifications()).every((item) => item.read)).toBe(true);
  });
});
