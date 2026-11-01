import type { Change, RoomEvent } from '@ssb/collab';
import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { createHub, type Hub } from '../mocks/realtime/hub';
import { signUp } from '../supabase/auth';
import { respondToRequest, sendFriendRequest } from '../supabase/friends';
import {
  addSteps,
  createRoom,
  inviteToRoom,
  joinRoom,
  roomState,
  sendMessage,
  stepsSince,
} from '../supabase/rooms';
import { memoryChannels } from '../test/memoryRooms';
import { loginAs, loginAsDemo } from '../test/renderApp';
import { mockSupabase } from '../test/server';
import { channels } from './roomChannel';
import {
  attachSurface,
  leaveSoon,
  sendLive,
  sendStep,
  sharePage,
  type SurfaceAdapter,
  useRoom,
} from './roomSession';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const clear: Change = { kind: 'paint-clear' };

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

/**
 * A room with the demo account and Ana in it, made by `owner`; the demo account is signed in
 * (this page) and the channels are a hub in memory, where Ana's browser can be too.
 */
async function roomOf(owner: 'demo' | 'ana') {
  const anaId = await anaAsFriend();
  if (owner === 'ana') loginAs(anaId);
  const made = await createRoom({
    title: 'Рисунка',
    projectId: 'demo-blog',
    width: 800,
    height: 600,
  });
  await inviteToRoom(made.id, [owner === 'ana' ? demoUserId : anaId]);
  if (owner === 'demo') loginAs(anaId);
  else loginAsDemo();
  await joinRoom(made.id);
  loginAsDemo();
  const hub = createHub(() => true);
  channels.open = memoryChannels(hub);
  return { room: await roomState(made.id), anaId, hub };
}

/** Another browser in the room: what reaches it, and its channel to send with. */
async function browserOf(hub: Hub, roomId: string, person: string) {
  const channel = await memoryChannels(hub)(roomId, person);
  const received: RoomEvent[] = [];
  channel.onEvent((event) => received.push(event));
  return { channel, received };
}

/** A surface that writes down what the room gives it. */
function recordingSurface(surface: 'paint' | 'sketch' = 'paint') {
  const steps: [string, number][] = [];
  const live: [string, RoomEvent][] = [];
  const replayed: [string, number][] = [];
  const adapter: SurfaceAdapter = {
    surface,
    replay: (_snapshots, kept) =>
      replayed.push(...kept.map((step) => [step.author, step.seq] as [string, number])),
    step: (author, seq) => steps.push([author, seq]),
    live: (author, event) => live.push([author, event]),
  };
  return { adapter, steps, live, replayed };
}

describe('being in a room', () => {
  it('reads the room again when someone invited comes in', async () => {
    const anaId = await anaAsFriend();
    const made = await createRoom({ title: 'Рисунка', width: 800, height: 600 });
    const hub = createHub(() => true);
    channels.open = memoryChannels(hub);
    await useRoom.getState().enter(await inviteToRoom(made.id, [anaId]), demoUserId);
    expect(useRoom.getState().room?.members[1]?.status).toBe('invited');
    loginAs(anaId);
    await joinRoom(made.id);
    loginAsDemo();
    await browserOf(hub, made.id, anaId);
    await waitFor(() => expect(useRoom.getState().room?.members[1]?.status).toBe('joined'));
    await waitFor(() => expect(liveText()).toBe('Ана Иванова влезе.'));
  });

  it('comes in, hears who comes and goes, and tells newcomers how it is', async () => {
    const { room, hub } = await roomOf('demo');
    await useRoom.getState().enter(room, demoUserId);
    expect(useRoom.getState()).toMatchObject({ phase: 'live', here: [demoUserId] });
    await waitFor(() => expect(liveText()).toBe('Влязохте в „Рисунка“.'));

    const ana = await browserOf(hub, room.id, room.members[1]?.id ?? '');
    expect(useRoom.getState().here).toHaveLength(2);
    await waitFor(() => expect(liveText()).toBe('Ана Иванова влезе.'));
    // The newcomer learns what I am doing.
    expect(ana.received).toContainEqual({
      t: 'status',
      surface: 'paint',
      voice: { on: false, muted: false },
    });

    ana.channel.send({ t: 'status', surface: 'sketch', voice: { on: true, muted: true } });
    expect(useRoom.getState().people[room.members[1]?.id ?? '']).toEqual({
      surface: 'sketch',
      voice: { on: true, muted: true },
    });

    ana.channel.close();
    expect(useRoom.getState().here).toEqual([demoUserId]);
    await waitFor(() => expect(liveText()).toBe('Ана Иванова излезе.'));
  });

  it('chats: my message is kept and sent, a message of someone else is shown and said', async () => {
    const { room, hub, anaId } = await roomOf('demo');
    loginAs(anaId);
    await sendMessage(room.id, 'Здрасти преди теб');
    loginAsDemo();
    await useRoom.getState().enter(room, demoUserId);
    // The chat so far comes with the room.
    expect(useRoom.getState().messages.map((message) => message.body)).toEqual([
      'Здрасти преди теб',
    ]);

    const ana = await browserOf(hub, room.id, anaId);
    await useRoom.getState().say('Здравей, Ана!');
    expect(ana.received).toContainEqual(
      expect.objectContaining({ t: 'chat', kind: 'text', body: 'Здравей, Ана!' }),
    );
    expect(mockSupabase.state.rooms.messages.map((message) => message.body)).toEqual([
      'Здрасти преди теб',
      'Здравей, Ана!',
    ]);

    const event: RoomEvent = {
      t: 'chat',
      id: 99,
      kind: 'caption',
      body: 'Нарисувай слънце',
      createdAt: new Date().toISOString(),
    };
    ana.channel.send(event);
    // The same message twice (over two ways) is shown once.
    ana.channel.send(event);
    expect(useRoom.getState().messages.map((message) => [message.author, message.body])).toEqual([
      [anaId, 'Здрасти преди теб'],
      [demoUserId, 'Здравей, Ана!'],
      [anaId, 'Нарисувай слънце'],
    ]);
    await waitFor(() => expect(liveText()).toBe('Ана Иванова каза: Нарисувай слънце'));
  });

  it("gives the surfaces each person's steps in their order, a missing one from the database", async () => {
    const { room, hub, anaId } = await roomOf('demo');
    await useRoom.getState().enter(room, demoUserId);
    const paint = recordingSurface();
    const sketch = recordingSurface('sketch');
    attachSurface(paint.adapter);
    attachSurface(sketch.adapter);
    const ana = await browserOf(hub, room.id, anaId);

    // Out of order: the second waits for the first.
    ana.channel.send({ t: 'step', surface: 'paint', seq: 1, change: clear });
    expect(paint.steps).toEqual([]);
    ana.channel.send({ t: 'step', surface: 'paint', seq: 0, change: clear });
    expect(paint.steps).toEqual([
      [anaId, 0],
      [anaId, 1],
    ]);
    // Twice: drawn once.
    ana.channel.send({ t: 'step', surface: 'paint', seq: 1, change: clear });
    expect(paint.steps).toHaveLength(2);

    // A step that never came over the channel is in the database: it is fetched and drawn first.
    loginAs(anaId);
    await addSteps(room.id, 'sketch', [{ seq: 0, change: { kind: 'sketch-remove', ids: ['a'] } }]);
    loginAsDemo();
    ana.channel.send({
      t: 'step',
      surface: 'sketch',
      seq: 1,
      change: { kind: 'sketch-remove', ids: ['b'] },
    });
    await waitFor(() =>
      expect(sketch.steps).toEqual([
        [anaId, 0],
        [anaId, 1],
      ]),
    );
    expect(paint.steps).toHaveLength(2);

    // Live events go to their surface only.
    ana.channel.send({ t: 'live', surface: 'sketch', cursor: { x: 1, y: 2 } });
    expect(sketch.live).toEqual([
      [anaId, { t: 'live', surface: 'sketch', cursor: { x: 1, y: 2 } }],
    ]);
    expect(paint.live).toEqual([]);
  });

  it('sends my steps to everyone, keeps them, and a surface that comes later gets them all', async () => {
    const { room, hub, anaId } = await roomOf('demo');
    await useRoom.getState().enter(room, demoUserId);
    const ana = await browserOf(hub, room.id, anaId);

    expect(sendStep('paint', clear)).toBe(0);
    expect(sendStep('paint', clear)).toBe(1);
    expect(ana.received.filter((event) => event.t === 'step')).toEqual([
      { t: 'step', surface: 'paint', seq: 0, change: clear },
      { t: 'step', surface: 'paint', seq: 1, change: clear },
    ]);
    await waitFor(async () =>
      expect((await stepsSince(room.id)).map((step) => [step.author, step.seq])).toEqual([
        [demoUserId, 0],
        [demoUserId, 1],
      ]),
    );

    const later = recordingSurface();
    attachSurface(later.adapter);
    expect(later.replayed).toEqual([
      [demoUserId, 0],
      [demoUserId, 1],
    ]);

    // Coming back: my count goes on after the steps already kept.
    await useRoom.getState().enter(room, demoUserId);
    expect(sendStep('paint', clear)).toBe(2);
  });

  it('sends what I do right now over the channel at most 4 times a second', async () => {
    const { room, hub, anaId } = await roomOf('demo');
    await useRoom.getState().enter(room, demoUserId);
    const ana = await browserOf(hub, room.id, anaId);
    const lives = () => ana.received.filter((event) => event.t === 'live');

    sendLive({ t: 'live', surface: 'paint', cursor: { x: 1, y: 1 } });
    sendLive({ t: 'live', surface: 'paint', cursor: { x: 2, y: 2 } });
    expect(lives()).toHaveLength(1);
    // The end of a stroke always goes.
    sendLive({ t: 'live', surface: 'paint', cursor: null, done: true });
    expect(lives()).toHaveLength(2);
  });

  it('ends when the owner closes the room or sends me out', async () => {
    const { room, hub, anaId } = await roomOf('ana');
    await useRoom.getState().enter(room, demoUserId);
    const ana = await browserOf(hub, room.id, anaId);

    ana.channel.send({ t: 'room', kind: 'removed', person: demoUserId });
    await waitFor(() => expect(useRoom.getState().ended).toBe('removed'));
    await waitFor(() => expect(liveText()).toBe('Домакинът ви изведе от стаята.'));

    await useRoom.getState().enter(room, demoUserId);
    const ana2 = await browserOf(hub, room.id, anaId);
    ana2.channel.send({ t: 'room', kind: 'closed' });
    expect(useRoom.getState()).toMatchObject({ phase: 'ended', ended: 'closed', here: [] });
    await waitFor(() => expect(liveText()).toBe('Домакинът приключи рисуването.'));
  });

  it("shares the owner's page with the guests, who read it again when told", async () => {
    const { room, hub, anaId } = await roomOf('demo');
    await useRoom.getState().enter(room, demoUserId);
    const ana = await browserOf(hub, room.id, anaId);
    sharePage({ root: { v: 1 } }, null);
    sharePage({ root: { v: 2 } }, null);
    await waitFor(() => expect(ana.received).toContainEqual({ t: 'room', kind: 'page' }), {
      timeout: 4000,
    });
    expect(ana.received.filter((event) => event.t === 'room')).toHaveLength(1);
    expect(mockSupabase.state.rooms.rooms.get(room.id)?.page).toEqual({ root: { v: 2 } });
  });

  it('a guest reads the page again when the owner says it changed', async () => {
    const { room, hub, anaId } = await roomOf('ana');
    await useRoom.getState().enter(room, demoUserId);
    const ana = await browserOf(hub, room.id, anaId);
    mockSupabase.state.rooms.rooms.get(room.id)!.page = { root: { new: true } };
    ana.channel.send({ t: 'room', kind: 'page' });
    await waitFor(() => expect(useRoom.getState().room?.page).toEqual({ root: { new: true } }));
    // Nothing to share for a guest.
    sharePage({ root: {} }, null);
    expect(mockSupabase.state.rooms.rooms.get(room.id)?.page).toEqual({ root: { new: true } });
  });

  it('stays in the room when its page is shown again at once, and leaves when it is gone', async () => {
    const { room } = await roomOf('ana');
    await useRoom.getState().enter(room, demoUserId);
    leaveSoon();
    await useRoom.getState().enter(room, demoUserId);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(useRoom.getState().phase).toBe('live');
    const status = () =>
      [...mockSupabase.state.rooms.members.values()].find((item) => item.userId === demoUserId)
        ?.status;
    expect(status()).toBe('joined');

    leaveSoon();
    await waitFor(() => expect(useRoom.getState().phase).toBe('idle'));
    await waitFor(() => expect(status()).toBe('left'));
  });

  it('a guest who leaves is out of the room until invited again', async () => {
    const asGuest = await roomOf('ana');
    await useRoom.getState().enter(asGuest.room, demoUserId);
    await useRoom.getState().leave();
    expect(useRoom.getState()).toMatchObject({ phase: 'ended', ended: 'left' });
    loginAs(asGuest.anaId);
    // No longer among the room's people (the owner may invite them again).
    expect((await roomState(asGuest.room.id)).members.map((member) => member.id)).toEqual([
      asGuest.anaId,
    ]);
  });

  it('the owner closes the room for everyone; a guest cannot', async () => {
    const { room, hub, anaId } = await roomOf('demo');
    await useRoom.getState().enter(room, demoUserId);
    const ana = await browserOf(hub, room.id, anaId);
    ana.channel.send({ t: 'room', kind: 'closed' });
    ana.channel.send({ t: 'room', kind: 'removed', person: demoUserId });
    expect(useRoom.getState().phase).toBe('live');

    await useRoom.getState().close();
    expect(ana.received).toContainEqual({ t: 'room', kind: 'closed' });
    expect(useRoom.getState()).toMatchObject({ phase: 'ended', ended: 'finished' });
    await waitFor(() => expect(liveText()).toBe('Приключихте рисуването заедно.'));
    loginAs(anaId);
    await expect(joinRoom(room.id)).rejects.toMatchObject({ problem: 'roomNotFound' });
  });

  it('cannot come in when the channel will not open', async () => {
    const { room } = await roomOf('demo');
    channels.open = () => Promise.reject(new Error('no'));
    await useRoom.getState().enter(room, demoUserId);
    expect(useRoom.getState()).toMatchObject({ phase: 'ended', ended: 'failed' });
    await waitFor(() => expect(liveText()).toBe('Не успяхме да влезем в стаята. Опитайте отново.'));
    expect(sendStep('paint', clear)).toBeNull();
  });
});
