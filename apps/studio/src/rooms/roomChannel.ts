import { readEvent, type RoomEvent } from '@ssb/collab';

import { settings, supabase } from '../supabase/client';

/**
 * A room's channel: what its people send each other (checked events, with who sent them) and
 * who is here. From the project it is Supabase Realtime (a private channel `room:<id>`, which
 * only the room's members may use); without keys and in the e2e tests the stand-in's WebSocket
 * of the dev server; in unit tests a hub in memory (`channels.open` is replaced).
 */
export interface RoomChannel {
  /** To everyone else in the room. */
  send(event: RoomEvent): void;
  /** Each checked event with who sent it; returns the way to stop listening. */
  onEvent(listener: (event: RoomEvent, from: string) => void): () => void;
  /** Who is in the room now (their ids), at once and on every change. */
  onPresence(listener: (here: string[]) => void): () => void;
  close(): void;
}

export type OpenChannel = (roomId: string, me: string) => Promise<RoomChannel>;

/** How many events a channel keeps while nobody listens yet. */
const earlyEvents = 1000;

/**
 * Listeners and the last presence, shared by every kind of channel. Events that come before the
 * first listener (while the room's history is still loading) are kept, and given to each
 * listener that starts in the same turn as the first one (the room's and its connections'), so
 * none is lost between opening the channel and listening to it.
 */
export function channelListeners() {
  const events = new Set<(event: RoomEvent, from: string) => void>();
  const presences = new Set<(here: string[]) => void>();
  let early: [RoomEvent, string][] | null = [];
  let closing = false;
  let here: string[] = [];
  return {
    event(raw: unknown, from: string) {
      const event = readEvent(raw);
      if (!event) return;
      if (early && early.length < earlyEvents) early.push([event, from]);
      for (const listener of events) listener(event, from);
    },
    presence(now: string[]) {
      here = now;
      for (const listener of presences) listener(now);
    },
    onEvent(listener: (event: RoomEvent, from: string) => void) {
      events.add(listener);
      if (early) {
        for (const [event, from] of [...early]) listener(event, from);
        if (!closing) {
          closing = true;
          queueMicrotask(() => {
            early = null;
          });
        }
      }
      return () => void events.delete(listener);
    },
    onPresence(listener: (now: string[]) => void) {
      presences.add(listener);
      listener(here);
      return () => void presences.delete(listener);
    },
    clear() {
      events.clear();
      presences.clear();
      early = null;
    },
  };
}

/** The room's private Realtime channel of the project. */
async function openSupabaseChannel(roomId: string, me: string): Promise<RoomChannel> {
  const client = supabase();
  await client.realtime.setAuth();
  const listeners = channelListeners();
  const channel = client.channel(`room:${roomId}`, {
    config: { private: true, broadcast: { self: false }, presence: { key: me } },
  });
  channel.on('broadcast', { event: 'room' }, ({ payload }) => {
    const envelope = payload as { from?: unknown; event?: unknown } | undefined;
    if (typeof envelope?.from === 'string' && envelope.from !== me) {
      listeners.event(envelope.event, envelope.from);
    }
  });
  channel.on('presence', { event: 'sync' }, () => {
    listeners.presence(Object.keys(channel.presenceState()).sort());
  });
  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === 'SUBSCRIBED') {
        void channel.track({ since: Date.now() });
        resolve();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        reject(error ?? new Error(status));
      }
    });
  });
  return {
    send(event) {
      void channel.send({ type: 'broadcast', event: 'room', payload: { from: me, event } });
    },
    onEvent: listeners.onEvent,
    onPresence: listeners.onPresence,
    close() {
      listeners.clear();
      void client.removeChannel(channel);
    },
  };
}

type HubMessage =
  | { type: 'event'; topic: string; from: string; event: unknown }
  | { type: 'presence'; topic: string; here: string[] }
  | { type: 'joined'; topic: string; ok: boolean };

let socket: Promise<WebSocket> | null = null;
const topics = new Map<string, ReturnType<typeof channelListeners>>();
const joins = new Map<string, (ok: boolean) => void>();

/** The one WebSocket of this page to the stand-in's hub, opened when a room first needs it. */
function hubSocket(): Promise<WebSocket> {
  socket ??= new Promise((resolve, reject) => {
    const url = new URL('/__together', window.location.href);
    url.protocol = url.protocol.replace('http', 'ws');
    const ws = new WebSocket(url);
    ws.addEventListener('open', () => resolve(ws));
    ws.addEventListener('error', () => reject(new Error('The stand-in hub is not there')));
    ws.addEventListener('close', () => {
      socket = null;
      for (const listeners of topics.values()) listeners.presence([]);
    });
    ws.addEventListener('message', (message) => {
      let data: HubMessage;
      try {
        data = JSON.parse(String(message.data)) as HubMessage;
      } catch {
        return;
      }
      if (data.type === 'joined') joins.get(data.topic)?.(data.ok);
      else if (data.type === 'event') topics.get(data.topic)?.event(data.event, data.from);
      else if (data.type === 'presence') topics.get(data.topic)?.presence(data.here);
    });
  });
  return socket;
}

/** The room's topic on the stand-in's hub of the dev server. */
async function openStandInChannel(roomId: string): Promise<RoomChannel> {
  const topic = `room:${roomId}`;
  const ws = await hubSocket();
  const { data } = await supabase().auth.getSession();
  const listeners = channelListeners();
  topics.set(topic, listeners);
  const ok = await new Promise<boolean>((resolve) => {
    joins.set(topic, resolve);
    ws.send(JSON.stringify({ type: 'join', topic, token: data.session?.access_token ?? '' }));
  });
  joins.delete(topic);
  if (!ok) {
    topics.delete(topic);
    throw new Error('Not a member of the room');
  }
  return {
    send(event) {
      ws.send(JSON.stringify({ type: 'send', topic, event }));
    },
    onEvent: listeners.onEvent,
    onPresence: listeners.onPresence,
    close() {
      listeners.clear();
      topics.delete(topic);
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'leave', topic }));
    },
  };
}

/** How rooms open their channel; tests put a hub in memory here. */
export const channels: { open: OpenChannel } = {
  open: (roomId, me) =>
    settings().standIn ? openStandInChannel(roomId) : openSupabaseChannel(roomId, me),
};
