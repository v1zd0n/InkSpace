import { type Rpc, RpcError, type RpcContext, signedIn, text } from './rpcBase';
import type { MockState } from './state';

/**
 * The stand-in of the friends' functions (supabase/migrations/…_friends.sql): the same names,
 * arguments, answers and error codes.
 */

export interface MockNotification {
  id: number;
  userId: string;
  kind: 'friend_request' | 'friend_accepted' | 'room_invite';
  actorId: string | null;
  roomId: string | null;
  read: boolean;
  createdAt: string;
}

export interface MockFriends {
  /** `<sender>><recipient>` → when. */
  requests: Map<string, string>;
  /** `<smaller id>|<bigger id>` → since when. */
  friendships: Map<string, string>;
  /** `<blocker>><blocked>`. */
  blocks: Set<string>;
  invites: Map<string, { inviter: string; expiresAt: number }>;
  notifications: MockNotification[];
}

export function emptyFriends(): MockFriends {
  return {
    requests: new Map(),
    friendships: new Map(),
    blocks: new Set(),
    invites: new Map(),
    notifications: [],
  };
}

const pair = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const now = () => new Date().toISOString();

export const areFriends = (state: MockState, a: string, b: string) =>
  state.friends.friendships.has(pair(a, b));

export const blockedBetween = (state: MockState, a: string, b: string) =>
  state.friends.blocks.has(`${a}>${b}`) || state.friends.blocks.has(`${b}>${a}`);

/** How `me` stands with `other` (like `relation_with`). */
export function relationWith(state: MockState, me: string, other: string): string {
  if (me === other) return 'me';
  if (state.friends.blocks.has(`${me}>${other}`)) return 'blocked';
  if (areFriends(state, me, other)) return 'friend';
  if (state.friends.requests.has(`${me}>${other}`)) return 'sent';
  if (state.friends.requests.has(`${other}>${me}`)) return 'received';
  return 'none';
}

/** Someone as others see them (like `person_json`). */
export function personJson(state: MockState, id: string | null) {
  const profile = id ? state.profiles.get(id) : undefined;
  if (!profile) return null;
  const { username, display_name, avatar_path } = profile;
  return { id: profile.id, username, display_name, avatar_path };
}

export function notify(
  state: MockState,
  userId: string,
  kind: MockNotification['kind'],
  actorId: string | null,
  roomId: string | null = null,
): void {
  const id = (state.friends.notifications.at(-1)?.id ?? 0) + 1;
  state.friends.notifications.push({
    id,
    userId,
    kind,
    actorId,
    roomId,
    read: false,
    createdAt: now(),
  });
}

function dropNotifications(state: MockState, test: (item: MockNotification) => boolean) {
  state.friends.notifications = state.friends.notifications.filter((item) => !test(item));
}

/** Friends from now on (like `befriend`). */
function befriend(state: MockState, me: string, other: string): void {
  if (!state.friends.friendships.has(pair(me, other))) {
    state.friends.friendships.set(pair(me, other), now());
  }
  state.friends.requests.delete(`${me}>${other}`);
  state.friends.requests.delete(`${other}>${me}`);
  dropNotifications(
    state,
    (item) =>
      item.kind === 'friend_request' &&
      ((item.userId === me && item.actorId === other) ||
        (item.userId === other && item.actorId === me)),
  );
  notify(state, other, 'friend_accepted', me);
}

const id = (value: unknown) => text(value) ?? '';
const relation = (context: RpcContext, me: string, other: string) => ({
  relation: relationWith(context.state, me, other),
});

/** Whether someone was here in the last 90 seconds and lets friends see it. */
function online(state: MockState, userId: string): boolean {
  const settings = state.settings.get(userId);
  if (!settings?.show_online || !settings.last_seen) return false;
  return Date.now() - Date.parse(settings.last_seen) < 90_000;
}

export const friendRpcs: Record<string, Rpc> = {
  search_people(context, args) {
    const me = signedIn(context).id;
    const words = (text(args.query) ?? '').trim().toLowerCase();
    if (words.length < 2) return [];
    return [...context.state.profiles.values()]
      .filter(
        (profile) =>
          profile.id !== me &&
          !blockedBetween(context.state, me, profile.id) &&
          (profile.username.startsWith(words) ||
            profile.display_name.toLowerCase().includes(words)),
      )
      .map((profile) => ({
        rank: profile.username.startsWith(words) ? 0 : 1,
        name: profile.display_name.toLowerCase(),
        person: {
          ...personJson(context.state, profile.id),
          relation: relationWith(context.state, me, profile.id),
        },
      }))
      .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
      .slice(0, 10)
      .map((item) => item.person);
  },

  send_friend_request(context, args) {
    const me = signedIn(context).id;
    const wanted = (text(args.to_username) ?? '').trim().toLowerCase();
    const other = [...context.state.profiles.values()].find((item) => item.username === wanted)?.id;
    if (!other || blockedBetween(context.state, me, other)) throw new RpcError('person_not_found');
    if (other === me) throw new RpcError('own_profile');
    if (areFriends(context.state, me, other)) return { relation: 'friend' };
    if (context.state.friends.requests.has(`${other}>${me}`)) {
      befriend(context.state, me, other);
      return { relation: 'friend' };
    }
    if (!context.state.friends.requests.has(`${me}>${other}`)) {
      context.state.friends.requests.set(`${me}>${other}`, now());
      notify(context.state, other, 'friend_request', me);
    }
    return { relation: 'sent' };
  },

  respond_friend_request(context, args) {
    const me = signedIn(context).id;
    const from = id(args.from_id);
    if (!context.state.friends.requests.has(`${from}>${me}`)) {
      throw new RpcError('request_not_found');
    }
    if (args.accept === true) {
      befriend(context.state, me, from);
      return { relation: 'friend' };
    }
    context.state.friends.requests.delete(`${from}>${me}`);
    dropNotifications(
      context.state,
      (item) => item.userId === me && item.actorId === from && item.kind === 'friend_request',
    );
    return { relation: 'none' };
  },

  cancel_friend_request(context, args) {
    const me = signedIn(context).id;
    const to = id(args.to_id);
    context.state.friends.requests.delete(`${me}>${to}`);
    dropNotifications(
      context.state,
      (item) => item.userId === to && item.actorId === me && item.kind === 'friend_request',
    );
    return relation(context, me, to);
  },

  remove_friend(context, args) {
    const me = signedIn(context).id;
    const friend = id(args.friend_id);
    context.state.friends.friendships.delete(pair(me, friend));
    return relation(context, me, friend);
  },

  block_person(context, args) {
    const me = signedIn(context).id;
    const person = id(args.person_id);
    if (person === me) throw new RpcError('own_profile');
    const { friends } = context.state;
    friends.blocks.add(`${me}>${person}`);
    friends.friendships.delete(pair(me, person));
    friends.requests.delete(`${me}>${person}`);
    friends.requests.delete(`${person}>${me}`);
    dropNotifications(
      context.state,
      (item) =>
        (item.userId === me && item.actorId === person) ||
        (item.userId === person && item.actorId === me),
    );
    return { relation: 'blocked' };
  },

  unblock_person(context, args) {
    const me = signedIn(context).id;
    const person = id(args.person_id);
    context.state.friends.blocks.delete(`${me}>${person}`);
    return relation(context, me, person);
  },

  my_friends(context) {
    const me = signedIn(context).id;
    return [...context.state.friends.friendships.entries()]
      .filter(([key]) => key.split('|').includes(me))
      .map(([key, since]) => {
        const friend = key.split('|').find((part) => part !== me) ?? '';
        return {
          ...personJson(context.state, friend),
          online: online(context.state, friend),
          since,
        };
      })
      .sort(
        (a, b) =>
          Number(b.online) - Number(a.online) ||
          (a.display_name ?? '').toLowerCase().localeCompare((b.display_name ?? '').toLowerCase()),
      );
  },

  my_friend_requests(context) {
    const me = signedIn(context).id;
    const all = [...context.state.friends.requests.entries()]
      .map(([key, sentAt]) => {
        const [sender = '', recipient = ''] = key.split('>');
        return { sender, recipient, sentAt };
      })
      .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
    return {
      incoming: all
        .filter((item) => item.recipient === me)
        .map((item) => ({ ...personJson(context.state, item.sender), sent_at: item.sentAt })),
      outgoing: all
        .filter((item) => item.sender === me)
        .map((item) => ({ ...personJson(context.state, item.recipient), sent_at: item.sentAt })),
    };
  },

  my_blocked(context) {
    const me = signedIn(context).id;
    return [...context.state.friends.blocks]
      .map((key) => key.split('>'))
      .filter(([blocker]) => blocker === me)
      .map(([, blocked]) => personJson(context.state, blocked ?? ''));
  },

  create_friend_invite(context) {
    const me = signedIn(context).id;
    const { invites } = context.state.friends;
    for (const [code, invite] of invites) {
      if (invite.inviter === me && invite.expiresAt < Date.now()) invites.delete(code);
    }
    if ([...invites.values()].filter((invite) => invite.inviter === me).length >= 20) {
      throw new RpcError('too_many_invites');
    }
    const code = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
    const expiresAt = Date.now() + 7 * 24 * 3600 * 1000;
    invites.set(code, { inviter: me, expiresAt });
    return { code, expires_at: new Date(expiresAt).toISOString() };
  },

  friend_invite_info(context, args) {
    const invite = context.state.friends.invites.get((text(args.invite_code) ?? '').trim());
    const inviter = invite ? personJson(context.state, invite.inviter) : null;
    if (!invite || !inviter) return null;
    const { username, display_name, avatar_path } = inviter;
    return {
      inviter: { username, display_name, avatar_path },
      expired: invite.expiresAt < Date.now(),
    };
  },

  accept_friend_invite(context, args) {
    const me = signedIn(context).id;
    const invite = context.state.friends.invites.get((text(args.invite_code) ?? '').trim());
    if (!invite || blockedBetween(context.state, me, invite.inviter)) {
      throw new RpcError('invite_not_found');
    }
    if (invite.expiresAt < Date.now()) throw new RpcError('invite_expired');
    if (invite.inviter === me) throw new RpcError('own_invite');
    if (!areFriends(context.state, me, invite.inviter)) befriend(context.state, me, invite.inviter);
    return { ...personJson(context.state, invite.inviter), relation: 'friend' };
  },

  my_notifications(context) {
    const me = signedIn(context).id;
    return context.state.friends.notifications
      .filter((item) => item.userId === me)
      .slice(-50)
      .reverse()
      .map((item) => ({
        id: item.id,
        kind: item.kind,
        actor: personJson(context.state, item.actorId),
        room_id: item.roomId,
        room_title: item.roomId
          ? (context.state.rooms.rooms.get(item.roomId)?.title ?? null)
          : null,
        read: item.read,
        created_at: item.createdAt,
      }));
  },

  mark_notifications_read(context, args) {
    const me = signedIn(context).id;
    const ids = Array.isArray(args.ids) ? args.ids : null;
    for (const item of context.state.friends.notifications) {
      if (item.userId === me && (!ids || ids.includes(item.id))) item.read = true;
    }
    return null;
  },
};
