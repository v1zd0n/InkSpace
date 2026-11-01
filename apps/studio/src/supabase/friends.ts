import { z } from 'zod';

import { supabase } from './client';

/**
 * Friends (supabase/migrations/…_friends.sql): finding people, requests, friendships, blocks,
 * invite links and the notifications they bring. Answers are checked before the studio trusts
 * them; problems come back as a `problem` the pages turn into words.
 */

export const relations = ['me', 'friend', 'sent', 'received', 'blocked', 'none'] as const;
/** How the signed-in person stands with someone. */
export type Relation = (typeof relations)[number];

const personSchema = z.object({
  id: z.string(),
  username: z.string(),
  display_name: z.string(),
  avatar_path: z.string().nullable(),
});

/** Someone as others see them. */
export interface Person {
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
}

export interface FoundPerson extends Person {
  relation: Relation;
}

export interface Friend extends Person {
  /** Here in the last 90 seconds, and lets friends see it. */
  online: boolean;
  since: string;
}

export interface RequestFrom extends Person {
  sentAt: string;
}

export interface FriendRequests {
  incoming: RequestFrom[];
  outgoing: RequestFrom[];
}

export const notificationKinds = ['friend_request', 'friend_accepted', 'room_invite'] as const;

export interface AppNotification {
  id: number;
  kind: (typeof notificationKinds)[number];
  actor: Person | null;
  roomId: string | null;
  /** The room of an invitation to draw together. */
  roomTitle: string | null;
  read: boolean;
  createdAt: string;
}

export type FriendsProblem =
  | 'personNotFound'
  | 'ownProfile'
  | 'requestNotFound'
  | 'inviteNotFound'
  | 'inviteExpired'
  | 'ownInvite'
  | 'tooManyInvites'
  | 'notSignedIn'
  | 'unexpected';

export class FriendsFailure extends Error {
  constructor(readonly problem: FriendsProblem) {
    super(problem);
  }
}

const problems: Record<string, FriendsProblem> = {
  person_not_found: 'personNotFound',
  own_profile: 'ownProfile',
  request_not_found: 'requestNotFound',
  invite_not_found: 'inviteNotFound',
  invite_expired: 'inviteExpired',
  own_invite: 'ownInvite',
  too_many_invites: 'tooManyInvites',
  not_signed_in: 'notSignedIn',
};

function problemOf(error: { code?: string; message?: string }): FriendsProblem {
  if (error.code === '42501') return 'notSignedIn';
  return problems[error.message ?? ''] ?? 'unexpected';
}

/** Calls a database function and checks its answer with a schema. */
async function call<T>(name: string, args: Record<string, unknown>, schema: z.ZodType<T>) {
  const { data, error } = await supabase().rpc(name, args);
  if (error) throw new FriendsFailure(problemOf(error));
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new FriendsFailure('unexpected');
  return parsed.data;
}

const personOf = (data: z.infer<typeof personSchema>): Person => ({
  id: data.id,
  username: data.username,
  displayName: data.display_name,
  avatarPath: data.avatar_path,
});

const relationSchema = z.object({ relation: z.enum(relations) });

/** Up to ten people whose username starts with the words, or whose name has them. */
export async function searchPeople(query: string): Promise<FoundPerson[]> {
  if (query.trim().length < 2) return [];
  const found = await call(
    'search_people',
    { query },
    z.array(personSchema.extend({ relation: z.enum(relations) })),
  );
  return found.map((item) => ({ ...personOf(item), relation: item.relation }));
}

export async function sendFriendRequest(username: string): Promise<Relation> {
  return (await call('send_friend_request', { to_username: username }, relationSchema)).relation;
}

export async function respondToRequest(fromId: string, accept: boolean): Promise<Relation> {
  return (await call('respond_friend_request', { from_id: fromId, accept }, relationSchema))
    .relation;
}

export async function cancelRequest(toId: string): Promise<Relation> {
  return (await call('cancel_friend_request', { to_id: toId }, relationSchema)).relation;
}

export async function removeFriend(friendId: string): Promise<Relation> {
  return (await call('remove_friend', { friend_id: friendId }, relationSchema)).relation;
}

export async function blockPerson(personId: string): Promise<Relation> {
  return (await call('block_person', { person_id: personId }, relationSchema)).relation;
}

export async function unblockPerson(personId: string): Promise<Relation> {
  return (await call('unblock_person', { person_id: personId }, relationSchema)).relation;
}

/** The friends, those here now first. */
export async function myFriends(): Promise<Friend[]> {
  const friends = await call(
    'my_friends',
    {},
    z.array(personSchema.extend({ online: z.boolean(), since: z.string() })),
  );
  return friends.map((item) => ({ ...personOf(item), online: item.online, since: item.since }));
}

/** The requests the person got and sent, the newest first. */
export async function myFriendRequests(): Promise<FriendRequests> {
  const request = personSchema.extend({ sent_at: z.string() });
  const answer = await call(
    'my_friend_requests',
    {},
    z.object({ incoming: z.array(request), outgoing: z.array(request) }),
  );
  const of = (item: z.infer<typeof request>): RequestFrom => ({
    ...personOf(item),
    sentAt: item.sent_at,
  });
  return { incoming: answer.incoming.map(of), outgoing: answer.outgoing.map(of) };
}

export async function myBlocked(): Promise<Person[]> {
  return (await call('my_blocked', {}, z.array(personSchema))).map(personOf);
}

/** A new link that makes anyone who opens it a friend, for a week. */
export async function createInvite(): Promise<{ code: string; expiresAt: string }> {
  const invite = await call(
    'create_friend_invite',
    {},
    z.object({ code: z.string(), expires_at: z.string() }),
  );
  return { code: invite.code, expiresAt: invite.expires_at };
}

export interface InviteInfo {
  inviter: Omit<Person, 'id'>;
  expired: boolean;
}

/** Who invites with a link (also before signing in), or null for no such link. */
export async function inviteInfo(code: string): Promise<InviteInfo | null> {
  const { data, error } = await supabase().rpc('friend_invite_info', { invite_code: code });
  if (error) throw new FriendsFailure(problemOf(error));
  const parsed = z
    .object({
      inviter: personSchema.omit({ id: true }),
      expired: z.boolean(),
    })
    .safeParse(data);
  if (!parsed.success) return null;
  const { inviter, expired } = parsed.data;
  return {
    inviter: {
      username: inviter.username,
      displayName: inviter.display_name,
      avatarPath: inviter.avatar_path,
    },
    expired,
  };
}

/** Opening someone's invite link makes the two friends; the inviter comes back. */
export async function acceptInvite(code: string): Promise<Person> {
  return personOf(await call('accept_friend_invite', { invite_code: code }, personSchema));
}

/** The last 50 notifications, the newest first. */
export async function myNotifications(): Promise<AppNotification[]> {
  const items = await call(
    'my_notifications',
    {},
    z.array(
      z.object({
        id: z.number(),
        kind: z.enum(notificationKinds),
        actor: personSchema.nullable(),
        room_id: z.string().nullable(),
        room_title: z.string().nullable().optional(),
        read: z.boolean(),
        created_at: z.string(),
      }),
    ),
  );
  return items.map((item) => ({
    id: item.id,
    kind: item.kind,
    actor: item.actor ? personOf(item.actor) : null,
    roomId: item.room_id,
    roomTitle: item.room_title ?? null,
    read: item.read,
    createdAt: item.created_at,
  }));
}

/** Marks notifications read: these, or all. */
export async function markNotificationsRead(ids?: number[]): Promise<void> {
  const { error } = await supabase().rpc('mark_notifications_read', { ids: ids ?? null });
  if (error) throw new FriendsFailure(problemOf(error));
}

/** The person is here: friends see them online for the next 90 seconds. */
export async function heartbeat(): Promise<void> {
  await supabase().rpc('heartbeat');
}
