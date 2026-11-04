import { areFriends, blockedBetween, notify, personJson } from './friends';
import { type Rpc, RpcError, signedIn, text } from './rpcBase';
import type { MockState } from './state';

/**
 * The stand-in of the rooms' functions (supabase/migrations/…_rooms.sql): the same names,
 * arguments, answers and error codes.
 */

export interface MockRoom {
  id: string;
  ownerId: string;
  title: string;
  projectId: string | null;
  page: unknown;
  site: unknown;
  width: number;
  height: number;
  createdAt: string;
  closed: boolean;
}

export interface MockMember {
  roomId: string;
  userId: string;
  role: 'owner' | 'guest';
  status: 'invited' | 'joined' | 'left' | 'removed';
  color: string;
  invitedAt: string;
  joinedAt: string | null;
}

export interface MockStep {
  id: number;
  roomId: string;
  authorId: string;
  surface: string;
  seq: number;
  change: unknown;
}

export interface MockRooms {
  rooms: Map<string, MockRoom>;
  /** `<room>|<user>`. */
  members: Map<string, MockMember>;
  steps: MockStep[];
  /** `<room>|<author>|<surface>`. */
  snapshots: Map<string, { seq: number; path: string }>;
  messages: {
    id: number;
    roomId: string;
    authorId: string;
    kind: string;
    body: string;
    createdAt: string;
  }[];
}

export function emptyRooms(): MockRooms {
  return { rooms: new Map(), members: new Map(), steps: [], snapshots: new Map(), messages: [] };
}

const colors = ['#d9412f', '#1d6fb8', '#2a8a4a', '#8a3fb8', '#b86a00', '#00838f'];
const now = () => new Date().toISOString();
const member = (state: MockState, room: string, user: string) =>
  state.rooms.members.get(`${room}|${user}`);

/** Whether someone is in a room now (joined, and the room open), as `is_room_member`. */
export function isRoomMember(state: MockState, room: string, user: string): boolean {
  return (
    member(state, room, user)?.status === 'joined' && state.rooms.rooms.get(room)?.closed === false
  );
}

function roomJson(state: MockState, id: string) {
  const room = state.rooms.rooms.get(id);
  if (!room) return null;
  const members = [...state.rooms.members.values()]
    .filter((item) => item.roomId === id && (item.status === 'invited' || item.status === 'joined'))
    .sort(
      (a, b) =>
        (a.role === 'owner' ? 0 : 1) - (b.role === 'owner' ? 0 : 1) ||
        (a.joinedAt ?? '9').localeCompare(b.joinedAt ?? '9') ||
        a.invitedAt.localeCompare(b.invitedAt),
    )
    .map((item) => ({
      ...personJson(state, item.userId),
      role: item.role,
      status: item.status,
      color: item.color,
    }));
  return {
    id: room.id,
    title: room.title,
    owner: personJson(state, room.ownerId),
    project_id: room.projectId,
    page: room.page,
    site: room.site,
    width: room.width,
    height: room.height,
    closed: room.closed,
    members,
  };
}

function ownerOnly(state: MockState, roomId: string, me: string): MockRoom {
  const room = state.rooms.rooms.get(roomId);
  if (!room || room.ownerId !== me || room.closed) throw new RpcError('room_not_found');
  return room;
}

function memberOnly(state: MockState, roomId: string, me: string): void {
  if (!isRoomMember(state, roomId, me)) throw new RpcError('room_not_found');
}

const number = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export const roomRpcs: Record<string, Rpc> = {
  create_room(context, args) {
    const me = signedIn(context).id;
    const { state } = context;
    const open = [...state.rooms.rooms.values()].filter(
      (room) => room.ownerId === me && !room.closed,
    );
    if (open.length >= 5) throw new RpcError('too_many_rooms');
    const id = crypto.randomUUID();
    state.rooms.rooms.set(id, {
      id,
      ownerId: me,
      title: (text(args.new_title) ?? '').trim().slice(0, 80) || 'Room',
      projectId: text(args.new_project_id),
      page: args.new_page ?? null,
      site: args.new_site ?? null,
      width: number(args.new_width, 1280),
      height: number(args.new_height, 2000),
      createdAt: now(),
      closed: false,
    });
    state.rooms.members.set(`${id}|${me}`, {
      roomId: id,
      userId: me,
      role: 'owner',
      status: 'joined',
      color: colors[0] ?? '#d9412f',
      invitedAt: now(),
      joinedAt: now(),
    });
    return roomJson(state, id);
  },

  invite_to_room(context, args) {
    const me = signedIn(context).id;
    const { state } = context;
    const roomId = text(args.room) ?? '';
    ownerOnly(state, roomId, me);
    const people = Array.isArray(args.people) ? args.people.map(String) : [];
    for (const person of people) {
      if (person === me || !areFriends(state, me, person) || blockedBetween(state, me, person)) {
        throw new RpcError('not_a_friend');
      }
      const already = member(state, roomId, person);
      if (already && (already.status === 'invited' || already.status === 'joined')) continue;
      if (already?.status === 'removed') continue;
      const places = [...state.rooms.members.values()].filter(
        (item) => item.roomId === roomId && (item.status === 'invited' || item.status === 'joined'),
      ).length;
      if (places >= 4) throw new RpcError('room_full');
      state.rooms.members.set(`${roomId}|${person}`, {
        roomId,
        userId: person,
        role: 'guest',
        status: 'invited',
        color: already?.color ?? colors[places % colors.length] ?? '#1d6fb8',
        invitedAt: now(),
        joinedAt: already?.joinedAt ?? null,
      });
      notify(state, person, 'room_invite', me, roomId);
    }
    return roomJson(state, roomId);
  },

  join_room(context, args) {
    const me = signedIn(context).id;
    const { state } = context;
    const roomId = text(args.room) ?? '';
    const mine = member(state, roomId, me);
    const room = state.rooms.rooms.get(roomId);
    if (!mine || !room || room.closed || mine.status === 'removed') {
      throw new RpcError('room_not_found');
    }
    mine.status = 'joined';
    mine.joinedAt ??= now();
    state.friends.notifications = state.friends.notifications.filter(
      (item) => !(item.userId === me && item.roomId === roomId && item.kind === 'room_invite'),
    );
    return roomJson(state, roomId);
  },

  leave_room(context, args) {
    const me = signedIn(context).id;
    const mine = member(context.state, text(args.room) ?? '', me);
    if (mine?.role === 'guest') mine.status = 'left';
    return null;
  },

  close_room(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    ownerOnly(context.state, roomId, me).closed = true;
    context.state.friends.notifications = context.state.friends.notifications.filter(
      (item) => !(item.roomId === roomId && item.kind === 'room_invite'),
    );
    return null;
  },

  update_room_page(context, args) {
    const me = signedIn(context).id;
    const room = ownerOnly(context.state, text(args.room) ?? '', me);
    room.page = args.new_page ?? null;
    if (args.new_site !== null && args.new_site !== undefined) room.site = args.new_site;
    return null;
  },

  remove_from_room(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    ownerOnly(context.state, roomId, me);
    const person = text(args.person) ?? '';
    const theirs = member(context.state, roomId, person);
    if (theirs?.role === 'guest') theirs.status = 'removed';
    context.state.friends.notifications = context.state.friends.notifications.filter(
      (item) => !(item.userId === person && item.roomId === roomId),
    );
    return roomJson(context.state, roomId);
  },

  room_state(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    if (isRoomMember(context.state, roomId, me)) return roomJson(context.state, roomId);
    const mine = member(context.state, roomId, me);
    const room = context.state.rooms.rooms.get(roomId);
    if (mine && room && !room.closed && (mine.status === 'invited' || mine.status === 'left')) {
      // What they are invited to, without the page and the site (only for those in the room).
      const shown: Record<string, unknown> = { ...roomJson(context.state, roomId) };
      delete shown.page;
      delete shown.site;
      return shown;
    }
    throw new RpcError('room_not_found');
  },

  my_rooms(context) {
    const me = signedIn(context).id;
    return [...context.state.rooms.members.values()]
      .filter(
        (item) => item.userId === me && (item.status === 'invited' || item.status === 'joined'),
      )
      .map((item) => context.state.rooms.rooms.get(item.roomId))
      .filter((room): room is MockRoom => Boolean(room && !room.closed))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((room) => ({
        id: room.id,
        title: room.title,
        owner: personJson(context.state, room.ownerId),
        status: member(context.state, room.id, me)?.status,
        created_at: room.createdAt,
      }));
  },

  add_room_steps(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    memberOnly(context.state, roomId, me);
    const surface = text(args.step_surface) ?? '';
    const steps = Array.isArray(args.steps) ? args.steps : null;
    if (!steps || steps.length > 50) throw new RpcError('invalid_steps');
    const { rooms } = context.state;
    const kept: { id: number; seq: number }[] = [];
    for (const step of steps as { seq?: unknown; change?: unknown }[]) {
      const seq = number(step.seq, -1);
      const existing = rooms.steps.find(
        (item) =>
          item.roomId === roomId &&
          item.authorId === me &&
          item.surface === surface &&
          item.seq === seq,
      );
      if (existing) {
        kept.push({ id: existing.id, seq });
        continue;
      }
      const id = (rooms.steps.at(-1)?.id ?? 0) + 1;
      rooms.steps.push({ id, roomId, authorId: me, surface, seq, change: step.change });
      kept.push({ id, seq });
    }
    return kept.sort((a, b) => a.id - b.id);
  },

  room_steps_since(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    memberOnly(context.state, roomId, me);
    const after = number(args.after_id, 0);
    return context.state.rooms.steps
      .filter((step) => step.roomId === roomId && step.id > after)
      .slice(0, 500)
      .map((step) => ({
        id: step.id,
        author_id: step.authorId,
        surface: step.surface,
        seq: step.seq,
        change: step.change,
      }));
  },

  save_room_snapshot(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    memberOnly(context.state, roomId, me);
    const surface = text(args.snapshot_surface) ?? '';
    const upto = number(args.upto, -1);
    const path = text(args.file) ?? '';
    if (path.split('/')[0] !== roomId) throw new RpcError('invalid_snapshot');
    const key = `${roomId}|${me}|${surface}`;
    const before = context.state.rooms.snapshots.get(key);
    if (!before || before.seq < upto) context.state.rooms.snapshots.set(key, { seq: upto, path });
    context.state.rooms.steps = context.state.rooms.steps.filter(
      (step) =>
        !(
          step.roomId === roomId &&
          step.authorId === me &&
          step.surface === surface &&
          step.seq <= upto
        ),
    );
    return null;
  },

  room_snapshots_of(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    memberOnly(context.state, roomId, me);
    return [...context.state.rooms.snapshots.entries()]
      .filter(([key]) => key.startsWith(`${roomId}|`))
      .map(([key, snapshot]) => {
        const [, author, surface] = key.split('|');
        return { author_id: author, surface, seq: snapshot.seq, path: snapshot.path };
      });
  },

  send_room_message(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    memberOnly(context.state, roomId, me);
    const body = (text(args.message) ?? '').trim();
    if (body.length < 1 || body.length > 1000) throw new RpcError('invalid_message');
    const kind = text(args.message_kind) === 'caption' ? 'caption' : 'text';
    const { messages } = context.state.rooms;
    const message = {
      id: (messages.at(-1)?.id ?? 0) + 1,
      roomId,
      authorId: me,
      kind,
      body,
      createdAt: now(),
    };
    messages.push(message);
    return {
      id: message.id,
      author_id: me,
      kind,
      body,
      created_at: message.createdAt,
    };
  },

  room_messages_of(context, args) {
    const me = signedIn(context).id;
    const roomId = text(args.room) ?? '';
    memberOnly(context.state, roomId, me);
    const before = typeof args.before_id === 'number' ? args.before_id : null;
    return context.state.rooms.messages
      .filter((message) => message.roomId === roomId && (before === null || message.id < before))
      .slice(-100)
      .map((message) => ({
        id: message.id,
        author_id: message.authorId,
        kind: message.kind,
        body: message.body,
        created_at: message.createdAt,
      }));
  },
};
