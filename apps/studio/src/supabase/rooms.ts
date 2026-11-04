import { type Change, changeSchema, type Surface, surfaces } from '@ssb/collab';
import { z } from 'zod';

import { supabase } from './client';
import type { Person } from './friends';

/**
 * Rooms of friends who draw together (supabase/migrations/…_rooms.sql): making one, inviting,
 * coming in and leaving, the steps of the drawing, its snapshots and the chat. Answers are
 * checked before the studio trusts them.
 */

const personSchema = z.object({
  id: z.string(),
  username: z.string(),
  display_name: z.string(),
  avatar_path: z.string().nullable(),
});

const memberSchema = personSchema.extend({
  role: z.enum(['owner', 'guest']),
  status: z.enum(['invited', 'joined']),
  color: z.string(),
});

const roomSchema = z.object({
  id: z.string(),
  title: z.string(),
  owner: personSchema,
  project_id: z.string().nullable(),
  page: z.unknown().optional(),
  site: z.unknown().optional(),
  width: z.number(),
  height: z.number(),
  closed: z.boolean(),
  members: z.array(memberSchema),
});

export interface RoomMember extends Person {
  role: 'owner' | 'guest';
  status: 'invited' | 'joined';
  /** The colour of their cursor and name in this room. */
  color: string;
}

export interface Room {
  id: string;
  title: string;
  owner: Person;
  projectId: string | null;
  /** A copy of the page the painting lies over (null for an invited person not in it yet). */
  page: unknown;
  site: unknown;
  width: number;
  height: number;
  closed: boolean;
  members: RoomMember[];
}

export interface RoomStep {
  id: number;
  author: string;
  surface: Surface;
  seq: number;
  change: Change;
}

export interface RoomMessage {
  id: number;
  author: string;
  kind: 'text' | 'caption';
  body: string;
  createdAt: string;
}

export type RoomsProblem =
  'roomNotFound' | 'roomFull' | 'notAFriend' | 'tooManyRooms' | 'notSignedIn' | 'unexpected';

export class RoomsFailure extends Error {
  constructor(readonly problem: RoomsProblem) {
    super(problem);
  }
}

const problems: Record<string, RoomsProblem> = {
  room_not_found: 'roomNotFound',
  room_full: 'roomFull',
  not_a_friend: 'notAFriend',
  too_many_rooms: 'tooManyRooms',
  not_signed_in: 'notSignedIn',
};

async function call<T>(name: string, args: Record<string, unknown>, schema: z.ZodType<T>) {
  const { data, error } = await supabase().rpc(name, args);
  if (error) {
    throw new RoomsFailure(
      error.code === '42501' ? 'notSignedIn' : (problems[error.message] ?? 'unexpected'),
    );
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new RoomsFailure('unexpected');
  return parsed.data;
}

const personOf = (data: z.infer<typeof personSchema>): Person => ({
  id: data.id,
  username: data.username,
  displayName: data.display_name,
  avatarPath: data.avatar_path,
});

function roomOf(data: z.infer<typeof roomSchema>): Room {
  return {
    id: data.id,
    title: data.title,
    owner: personOf(data.owner),
    projectId: data.project_id,
    page: data.page ?? null,
    site: data.site ?? null,
    width: data.width,
    height: data.height,
    closed: data.closed,
    members: data.members.map((item) => ({
      ...personOf(item),
      role: item.role,
      status: item.status,
      color: item.color,
    })),
  };
}

export interface NewRoom {
  title: string;
  projectId?: string;
  /** The page the painting lies over and the site's look, for the guests. */
  page?: unknown;
  site?: unknown;
  width: number;
  height: number;
}

export async function createRoom(room: NewRoom): Promise<Room> {
  return roomOf(
    await call(
      'create_room',
      {
        new_title: room.title,
        new_project_id: room.projectId ?? null,
        new_page: room.page ?? null,
        new_site: room.site ?? null,
        new_width: Math.round(room.width),
        new_height: Math.round(room.height),
      },
      roomSchema,
    ),
  );
}

export async function inviteToRoom(roomId: string, people: string[]): Promise<Room> {
  return roomOf(await call('invite_to_room', { room: roomId, people }, roomSchema));
}

export async function joinRoom(roomId: string): Promise<Room> {
  return roomOf(await call('join_room', { room: roomId }, roomSchema));
}

export async function leaveRoom(roomId: string): Promise<void> {
  await call('leave_room', { room: roomId }, z.null());
}

export async function closeRoom(roomId: string): Promise<void> {
  await call('close_room', { room: roomId }, z.null());
}

/** The owner's page and site under the drawing, for the guests (after the page changed). */
export async function updateRoomPage(roomId: string, page: unknown, site?: unknown): Promise<void> {
  await call(
    'update_room_page',
    { room: roomId, new_page: page, new_site: site ?? null },
    z.null(),
  );
}

export async function removeFromRoom(roomId: string, person: string): Promise<Room> {
  return roomOf(await call('remove_from_room', { room: roomId, person }, roomSchema));
}

/** The room as its members see it; for an invited person, what they are invited to. */
export async function roomState(roomId: string): Promise<Room> {
  return roomOf(await call('room_state', { room: roomId }, roomSchema));
}

export interface RoomInvitation {
  id: string;
  title: string;
  owner: Person;
  status: 'invited' | 'joined';
}

/** The open rooms the person is in or invited to. */
export async function myRooms(): Promise<RoomInvitation[]> {
  const rooms = await call(
    'my_rooms',
    {},
    z.array(
      z.object({
        id: z.string(),
        title: z.string(),
        owner: personSchema,
        status: z.enum(['invited', 'joined']),
      }),
    ),
  );
  return rooms.map((room) => ({ ...room, owner: personOf(room.owner) }));
}

/** Keeps finished steps of the signed-in person's drawing; gives their ids, for the order. */
export async function addSteps(
  roomId: string,
  surface: Surface,
  steps: { seq: number; change: Change }[],
): Promise<{ id: number; seq: number }[]> {
  return call(
    'add_room_steps',
    { room: roomId, step_surface: surface, steps },
    z.array(z.object({ id: z.number(), seq: z.number() })),
  );
}

/** The steps after one, in the order they were kept (500 at most; ask again for more). */
export async function stepsSince(roomId: string, afterId = 0): Promise<RoomStep[]> {
  const steps = await call(
    'room_steps_since',
    { room: roomId, after_id: afterId },
    z.array(
      z.object({
        id: z.number(),
        author_id: z.string(),
        surface: z.enum(surfaces),
        seq: z.number(),
        // A step that does not fit is left out below, not the whole answer.
        change: z.unknown(),
      }),
    ),
  );
  return steps.flatMap((step) => {
    const change = changeSchema.safeParse(step.change);
    return change.success
      ? [
          {
            id: step.id,
            author: step.author_id,
            surface: step.surface,
            seq: step.seq,
            change: change.data,
          },
        ]
      : [];
  });
}

export interface RoomSnapshot {
  author: string;
  surface: Surface;
  seq: number;
  path: string;
}

export async function saveSnapshot(
  roomId: string,
  surface: Surface,
  upto: number,
  path: string,
): Promise<void> {
  await call(
    'save_room_snapshot',
    { room: roomId, snapshot_surface: surface, upto, file: path },
    z.null(),
  );
}

export async function snapshotsOf(roomId: string): Promise<RoomSnapshot[]> {
  const snapshots = await call(
    'room_snapshots_of',
    { room: roomId },
    z.array(
      z.object({
        author_id: z.string(),
        surface: z.enum(surfaces),
        seq: z.number(),
        path: z.string(),
      }),
    ),
  );
  return snapshots.map((item) => ({
    author: item.author_id,
    surface: item.surface,
    seq: item.seq,
    path: item.path,
  }));
}

const messageSchema = z.object({
  id: z.number(),
  author_id: z.string(),
  kind: z.enum(['text', 'caption']),
  body: z.string(),
  created_at: z.string(),
});

const messageOf = (data: z.infer<typeof messageSchema>): RoomMessage => ({
  id: data.id,
  author: data.author_id,
  kind: data.kind,
  body: data.body,
  createdAt: data.created_at,
});

export async function sendMessage(
  roomId: string,
  body: string,
  kind: 'text' | 'caption' = 'text',
): Promise<RoomMessage> {
  return messageOf(
    await call(
      'send_room_message',
      { room: roomId, message: body, message_kind: kind },
      messageSchema,
    ),
  );
}

/** The last 100 messages (before one, for older ones), the oldest first. */
export async function messagesOf(roomId: string, beforeId?: number): Promise<RoomMessage[]> {
  const messages = await call(
    'room_messages_of',
    { room: roomId, before_id: beforeId ?? null },
    z.array(messageSchema),
  );
  return messages.map(messageOf);
}

const roomFiles = () => supabase().storage.from('rooms');

/** Keeps a picture of the painting in the room's folder; gives its path. */
export async function uploadRoomPicture(
  roomId: string,
  picture: Blob,
  name: string,
): Promise<string> {
  const path = `${roomId}/${name}`;
  const { error } = await roomFiles().upload(path, picture, {
    contentType: picture.type || 'image/png',
    upsert: true,
  });
  if (error) throw new RoomsFailure('unexpected');
  return path;
}

export async function downloadRoomPicture(path: string): Promise<Blob> {
  const { data, error } = await roomFiles().download(path);
  if (error || !data) throw new RoomsFailure('unexpected');
  return data;
}
