import { announce } from '@ssb/a11y';
import { type Change, fitsInEvent, type RoomEvent, StepLog, type Surface } from '@ssb/collab';
import { create } from 'zustand';

import { i18n } from '../i18n';
import {
  addSteps,
  closeRoom,
  inviteToRoom,
  leaveRoom,
  messagesOf,
  removeFromRoom,
  type Room,
  type RoomMessage,
  type RoomSnapshot,
  type RoomStep,
  roomState,
  sendMessage,
  snapshotsOf,
  stepsSince,
  updateRoomPage,
} from '../supabase/rooms';
import { iceServers, Mesh } from './mesh';
import { channels, type RoomChannel } from './roomChannel';

/**
 * Being in a room: its channel and the direct connections, who is here and what they are doing,
 * the chat, and the steps of the drawing in each person's order – given to the painting and the
 * sketch (their adapters), with the history for whoever comes later. One room at a time.
 */

type LiveEvent = Extract<RoomEvent, { t: 'live' }>;

/** What a surface (the painting, the sketch) does with the room's drawing. */
export interface SurfaceAdapter {
  surface: Surface;
  /** Everything drawn before it came: snapshots, then the steps in each person's order. */
  replay(snapshots: RoomSnapshot[], steps: RoomStep[]): void;
  /** A step of someone, in their order. */
  step(author: string, seq: number, change: Change): void;
  /** What someone is doing right now. */
  live(author: string, event: LiveEvent): void;
  /** Finish an in-progress gesture or image upload before explicitly leaving. */
  settle?(): Promise<void>;
  /** Apply committed steps already received before closing the surface. */
  drain?(): Promise<void>;
}

/** How someone of the room is now. */
export interface PersonNow {
  surface: Surface;
  tool?: string;
  voice: { on: boolean; muted: boolean };
}

export type RoomPhase = 'idle' | 'connecting' | 'live' | 'ended';
/** How the room ended for me: the owner closed it, sent me out, I left, it failed, or I closed it. */
export type RoomEnd = 'closed' | 'removed' | 'left' | 'failed' | 'finished';

interface RoomStateData {
  room: Room | null;
  me: string | null;
  phase: RoomPhase;
  ended: RoomEnd | null;
  /** Who is in the room now (their ids). */
  here: string[];
  messages: RoomMessage[];
  people: Record<string, PersonNow>;
  /** What each person is saying right now, written down (live captions). */
  captions: Record<string, { text: string; at: number }>;
  /** The panel "Заедно" is open (over the column of the sections). */
  panelOpen: boolean;
}

interface RoomActions {
  setPanelOpen(open: boolean): void;
  enter(room: Room, me: string): Promise<void>;
  /** Leaves the room (a guest is out of it until invited again; the owner may come back). */
  leave(): Promise<void>;
  /** The owner ends drawing together for everyone (it stays open when that fails). */
  close(): Promise<void>;
  invite(people: string[]): Promise<void>;
  remove(person: string): Promise<void>;
  say(body: string, kind?: 'text' | 'caption'): Promise<void>;
  /** How I am now: said to the others (and again to whoever comes). */
  setStatus(status: PersonNow): void;
  reset(): void;
}

const initial: RoomStateData = {
  room: null,
  me: null,
  phase: 'idle',
  ended: null,
  here: [],
  messages: [],
  people: {},
  captions: {},
  panelOpen: false,
};

/** The connections and records behind the store (not state that React shows). */
interface Wiring {
  channel: RoomChannel;
  mesh: Mesh | null;
  log: StepLog;
  /** The history: snapshots, and every step kept or received, in the order they came. */
  snapshots: RoomSnapshot[];
  steps: RoomStep[];
  /** Steps that came before the ones before them, by `author|surface` and count. */
  waiting: Map<string, Map<number, RoomStep>>;
  adapters: Set<SurfaceAdapter>;
  /** My next count on each surface. */
  next: Record<Surface, number>;
  /** My steps not yet kept in the database. */
  unsaved: Record<Surface, { seq: number; change: Change }[]>;
  saving: ReturnType<typeof setTimeout> | null;
  savingBatch?: Promise<void>;
  status: PersonNow;
  lastChannelLive: number;
  stop: (() => void)[];
}

let wiring: Wiring | null = null;

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key as never, { ...options });

function nameOf(id: string): string {
  const room = useRoom.getState().room;
  return room?.members.find((member) => member.id === id)?.displayName ?? t('rooms.someone');
}

/** Gives a step to the surfaces, in the author's order, after the ones it waits for. */
function deliver(step: RoomStep): void {
  const wired = wiring;
  if (!wired) return;
  const key = `${step.author}|${step.surface}`;
  const arrival = wired.log.take(step.author, step.surface, step.seq);
  if (arrival === 'seen') return;
  if (arrival === 'gap') {
    const waiting = wired.waiting.get(key) ?? new Map<number, RoomStep>();
    waiting.set(step.seq, step);
    wired.waiting.set(key, waiting);
    scheduleCatchUp();
    return;
  }
  wired.steps.push(step);
  for (const adapter of wired.adapters) {
    if (adapter.surface === step.surface) adapter.step(step.author, step.seq, step.change);
  }
  // The ones that waited for this one.
  const waiting = wired.waiting.get(key);
  const following = waiting?.get(step.seq + 1);
  if (waiting && following) {
    waiting.delete(step.seq + 1);
    deliver(following);
  }
}

let catchUp: ReturnType<typeof setTimeout> | null = null;

/** Missing steps come from the database (their author keeps them a moment after they are made). */
function scheduleCatchUp(attempt = 0): void {
  if (catchUp || !wiring) return;
  catchUp = setTimeout(
    () => {
      catchUp = null;
      const wired = wiring;
      const room = useRoom.getState().room;
      if (!wired || !room) return;
      void stepsSince(room.id, 0)
        .then((steps) => {
          for (const step of steps) deliver(step);
          const stillWaiting = [...wired.waiting.values()].some((waiting) => waiting.size > 0);
          if (stillWaiting && attempt < 5) scheduleCatchUp(attempt + 1);
        })
        .catch(() => {
          if (attempt < 5) scheduleCatchUp(attempt + 1);
        });
    },
    500 * (attempt + 1),
  );
}

/** My steps are kept in the database a moment after they are made, a few at once. */
function saveSteps(wired: Wiring, roomId: string): Promise<void> {
  if (wired.savingBatch) return wired.savingBatch;
  wired.savingBatch = (async () => {
    for (const surface of ['paint', 'sketch'] as const) {
      while (wired.unsaved[surface].length) {
        const batch = wired.unsaved[surface].slice(0, 50);
        await addSteps(roomId, surface, batch);
        wired.unsaved[surface].splice(0, batch.length);
      }
    }
  })().finally(() => {
    wired.savingBatch = undefined;
  });
  return wired.savingBatch;
}

async function settleRoom(wired: Wiring, roomId: string): Promise<void> {
  await Promise.all([...wired.adapters].map((adapter) => adapter.settle?.()));
  if (wired.saving) clearTimeout(wired.saving);
  wired.saving = null;
  await saveSteps(wired, roomId);
  // An in-flight batch may have passed one surface before a last step was queued there.
  if (wired.unsaved.paint.length || wired.unsaved.sketch.length) await saveSteps(wired, roomId);
}

function scheduleSave(): void {
  const wired = wiring;
  const room = useRoom.getState().room;
  if (!wired || !room || wired.saving) return;
  wired.saving = setTimeout(() => {
    wired.saving = null;
    void saveSteps(wired, room.id)
      .catch(() => undefined)
      .finally(() => {
        if (wiring === wired && (wired.unsaved.paint.length || wired.unsaved.sketch.length)) {
          scheduleSave();
        }
      });
  }, 400);
}

/** A finished step of mine: to everyone now, and to the database for later. */
export function sendStep(surface: Surface, change: Change): number | null {
  const wired = wiring;
  const { me, phase } = useRoom.getState();
  if (!wired || !me || phase !== 'live') return null;
  const seq = wired.next[surface];
  wired.next[surface] = seq + 1;
  wired.log.take(me, surface, seq);
  const event: RoomEvent = { t: 'step', surface, seq, change };
  if (fitsInEvent(event)) wired.channel.send(event);
  wired.steps.push({ id: 0, author: me, surface, seq, change });
  wired.unsaved[surface].push({ seq, change });
  scheduleSave();
  return seq;
}

/**
 * What I am doing right now: over the direct connections when there are, else over the room's
 * channel at most 4 times a second (Supabase's quota is for the whole project).
 */
export function sendLive(event: LiveEvent): void {
  const wired = wiring;
  const { me, here } = useRoom.getState();
  if (!wired || !me) return;
  const reached = wired.mesh?.sendData(event) ?? [];
  const missing = here.some((id) => id !== me && !reached.includes(id));
  const now = Date.now();
  if (missing && (now - wired.lastChannelLive >= 250 || event.done)) {
    wired.lastChannelLive = now;
    wired.channel.send(event);
  }
}

let pageTimer: ReturnType<typeof setTimeout> | null = null;
/** How long the owner's page rests before the guests get it (a few changes at once). */
export const pageDelayMs = 1000;

/**
 * The owner's page or site changed (the sketch became blocks, say): the guests' copy is updated
 * a moment later, and they are told to read it again. Nothing for a guest, or outside a room.
 */
export function sharePage(page: unknown, site: unknown): void {
  const { room, me, phase } = useRoom.getState();
  if (!wiring || !room || room.owner.id !== me || phase !== 'live') return;
  if (pageTimer) clearTimeout(pageTimer);
  pageTimer = setTimeout(() => {
    pageTimer = null;
    void updateRoomPage(room.id, page, site)
      .then(() => wiring?.channel.send({ t: 'room', kind: 'page' }))
      .catch(() => undefined);
  }, pageDelayMs);
}

/** Whether I am in the voice chat, and muted (the others see it beside my name). */
export function setVoice(voice: PersonNow['voice']): void {
  const wired = wiring;
  if (!wired) return;
  useRoom.getState().setStatus({ ...wired.status, voice });
}

let lastCaption = 0;
/** What I am saying right now, written down, for the others (at most 4 times a second). */
export function sendCaption(text: string, final: boolean): void {
  const wired = wiring;
  const now = Date.now();
  const { me } = useRoom.getState();
  if (wired && me) showCaption(me, text.slice(0, 500));
  if (!wired || (!final && now - lastCaption < 250)) return;
  lastCaption = now;
  wired.channel.send({ t: 'caption', text: text.slice(0, 500), final });
}

function showCaption(author: string, text: string): void {
  useRoom.setState((state) => {
    const captions = { ...state.captions };
    if (text) captions[author] = { text, at: Date.now() };
    else delete captions[author];
    return { captions };
  });
}

/** Which surface I am on now (the others see it beside my name). */
export function showSurface(surface: Surface): void {
  const wired = wiring;
  if (!wired || wired.status.surface === surface) return;
  useRoom.getState().setStatus({ ...wired.status, surface });
}

/** A surface takes part in the room: it gets the history at once, then every step. */
export function attachSurface(adapter: SurfaceAdapter): () => void {
  const wired = wiring;
  if (!wired) return () => undefined;
  wired.adapters.add(adapter);
  adapter.replay(
    wired.snapshots.filter((snapshot) => snapshot.surface === adapter.surface),
    wired.steps.filter((step) => step.surface === adapter.surface),
  );
  return () => {
    wired.adapters.delete(adapter);
  };
}

function onEvent(event: RoomEvent, from: string): void {
  const wired = wiring;
  if (!wired) return;
  switch (event.t) {
    case 'step':
      deliver({
        id: 0,
        author: from,
        surface: event.surface,
        seq: event.seq,
        change: event.change,
      });
      break;
    case 'live':
      for (const adapter of wired.adapters) {
        if (adapter.surface === event.surface) adapter.live(from, event);
      }
      break;
    case 'status':
      useRoom.setState((state) => ({
        people: {
          ...state.people,
          [from]: { surface: event.surface, tool: event.tool, voice: event.voice },
        },
      }));
      break;
    case 'caption':
      showCaption(from, event.text);
      break;
    case 'chat': {
      const state = useRoom.getState();
      if (state.messages.some((message) => message.id === event.id)) break;
      const message: RoomMessage = {
        id: event.id,
        author: from,
        kind: event.kind,
        body: event.body,
        createdAt: event.createdAt,
      };
      useRoom.setState({ messages: [...state.messages, message] });
      announce(
        t(event.kind === 'caption' ? 'rooms.chat.saidCaption' : 'rooms.chat.said', {
          name: nameOf(from),
          body: event.body,
        }),
      );
      break;
    }
    case 'room': {
      const { me, room } = useRoom.getState();
      if (from !== room?.owner.id) break;
      if (event.kind === 'closed') {
        const drains = [...wired.adapters].flatMap((adapter) =>
          adapter.drain ? [adapter.drain()] : [],
        );
        if (drains.length === 0) end('closed');
        else
          void Promise.allSettled(drains).then(() => {
            if (wiring === wired) end('closed');
          });
      } else if (event.kind === 'removed' && event.person === me) end('removed');
      else void refreshRoom();
      break;
    }
    default:
      break;
  }
}

async function refreshRoom(): Promise<void> {
  const room = useRoom.getState().room;
  if (!room) return;
  try {
    useRoom.setState({ room: await roomState(room.id) });
  } catch {
    // The room is gone for me: said by its own event.
  }
}

function onPresence(here: string[]): void {
  const state = useRoom.getState();
  const before = new Set(state.here);
  const now = new Set(here);
  useRoom.setState({ here });
  wiring?.mesh?.update(here);
  if (state.phase !== 'live') return;
  // Someone here the room does not know as in it yet (new, or invited a moment ago): read it again.
  const unknown = here.some(
    (id) => !state.room?.members.some((member) => member.id === id && member.status === 'joined'),
  );
  const announceChanges = () => {
    for (const id of here) {
      if (!before.has(id) && id !== state.me) announce(t('rooms.came', { name: nameOf(id) }));
    }
    for (const id of before) {
      if (!now.has(id) && id !== state.me) announce(t('rooms.went', { name: nameOf(id) }));
    }
  };
  // Someone new came: tell them how I am, and learn their name first.
  if ([...now].some((id) => !before.has(id) && id !== state.me) && wiring) {
    wiring.channel.send({ t: 'status', ...wiring.status });
  }
  if (unknown) void refreshRoom().then(announceChanges);
  else announceChanges();
}

function end(reason: RoomEnd): void {
  const wired = wiring;
  wiring = null;
  if (catchUp) clearTimeout(catchUp);
  catchUp = null;
  if (pageTimer) clearTimeout(pageTimer);
  pageTimer = null;
  if (wired) {
    if (wired.saving) clearTimeout(wired.saving);
    for (const stop of wired.stop) stop();
    wired.mesh?.close();
    wired.channel.close();
  }
  useRoom.setState({ phase: 'ended', ended: reason, here: [], captions: {} });
  announce(t(`rooms.ended.${reason}`));
}

async function persistedSteps(roomId: string): Promise<RoomStep[]> {
  const steps: RoomStep[] = [];
  for (let after = 0; ;) {
    const page = await stepsSince(roomId, after);
    steps.push(...page);
    if (page.length < 500) break;
    after = page.at(-1)?.id ?? after;
  }
  return steps;
}

/** Everything kept of the room, page after page of steps. */
async function history(roomId: string) {
  const [snapshots, messages, steps] = await Promise.all([
    snapshotsOf(roomId),
    messagesOf(roomId),
    persistedSteps(roomId),
  ]);
  return { snapshots, steps, messages };
}

let leaving: ReturnType<typeof setTimeout> | null = null;

/**
 * Leaves the room a moment later, unless the same room is entered again meanwhile: a page that
 * is shown again at once (React does that in development) stays in its room.
 */
export function leaveSoon(): void {
  if (leaving) clearTimeout(leaving);
  leaving = setTimeout(() => {
    leaving = null;
    const { room, phase, leave, reset } = useRoom.getState();
    if (phase === 'idle' || phase === 'ended') reset();
    else
      void leave().then(() => {
        const current = useRoom.getState();
        if (current.room?.id === room?.id && current.phase === 'ended') current.reset();
      });
  }, 0);
}

export const useRoom = create<RoomStateData & RoomActions>()((set, get) => ({
  ...initial,

  setPanelOpen: (open) => set({ panelOpen: open }),

  async enter(room, me) {
    const now = get();
    if (leaving) {
      clearTimeout(leaving);
      leaving = null;
      // Shown again at once: still in (or coming into) the same room.
      if (now.room?.id === room.id && (now.phase === 'live' || now.phase === 'connecting')) return;
      // Another room: the one before is left first.
      if (now.phase !== 'idle') await get().leave();
    }
    if (wiring) end('left');
    set({ ...initial, room, me, phase: 'connecting', panelOpen: get().panelOpen });
    try {
      const [channel, kept] = await Promise.all([channels.open(room.id, me), history(room.id)]);
      const log = new StepLog();
      const next = { paint: 0, sketch: 0 };
      for (const snapshot of kept.snapshots) {
        log.startAfter(snapshot.author, snapshot.surface, snapshot.seq);
        if (snapshot.author === me) {
          next[snapshot.surface] = Math.max(next[snapshot.surface], snapshot.seq + 1);
        }
      }
      for (const step of kept.steps) {
        if (step.author === me) next[step.surface] = Math.max(next[step.surface], step.seq + 1);
      }
      const status: PersonNow = { surface: 'paint', voice: { on: false, muted: false } };
      wiring = {
        channel,
        mesh: null,
        log,
        snapshots: kept.snapshots,
        steps: [],
        waiting: new Map(),
        adapters: new Set(),
        next,
        unsaved: { paint: [], sketch: [] },
        saving: null,
        status,
        lastChannelLive: 0,
        stop: [],
      };
      // The kept steps go the way of every step: in each person's order, a missing one awaited.
      for (const step of kept.steps) deliver(step);
      if (typeof RTCPeerConnection === 'function') {
        wiring.mesh = new Mesh({
          me,
          channel,
          iceServers: iceServers(import.meta.env),
          onData: (from, event) => onEvent(event, from),
          onVoice: (from, stream) => roomVoices.emit(from, stream),
        });
      }
      wiring.stop.push(channel.onEvent(onEvent), channel.onPresence(onPresence));
      set({ phase: 'live', messages: kept.messages, people: { [me]: status } });
      channel.send({ t: 'status', ...status });
      announce(t('rooms.entered', { title: room.title }));
    } catch {
      set({ phase: 'ended', ended: 'failed' });
      announce(t('rooms.ended.failed'));
    }
  },

  async leave() {
    const { room, me } = get();
    const wired = wiring;
    const owner = room?.owner.id === me;
    if (room && wired) await settleRoom(wired, room.id).catch(() => undefined);
    if (wiring !== wired) return;
    end('left');
    if (room && !owner) await leaveRoom(room.id).catch(() => undefined);
  },

  async close() {
    const { room } = get();
    const wired = wiring;
    if (!room || !wired) return;
    await settleRoom(wired, room.id);
    const steps = await persistedSteps(room.id);
    if (wiring !== wired) return;
    for (const step of steps) deliver(step);
    await Promise.all([...wired.adapters].map((adapter) => adapter.drain?.()));
    await closeRoom(room.id);
    wired.channel.send({ t: 'room', kind: 'closed' });
    await Promise.allSettled([...wired.adapters].map((adapter) => adapter.drain?.()));
    if (wiring === wired) end('finished');
  },

  async invite(people) {
    const { room } = get();
    if (!room) return;
    set({ room: await inviteToRoom(room.id, people) });
  },

  async remove(person) {
    const { room } = get();
    if (!room || !wiring) return;
    const updated = await removeFromRoom(room.id, person);
    wiring?.channel.send({ t: 'room', kind: 'removed', person });
    set({ room: updated });
  },

  async say(body, kind = 'text') {
    const { room } = get();
    const wired = wiring;
    if (!room || !wired) return;
    const message = await sendMessage(room.id, body, kind);
    set((state) => ({ messages: [...state.messages, message] }));
    wired.channel.send({
      t: 'chat',
      id: message.id,
      kind: message.kind,
      body: message.body,
      createdAt: message.createdAt,
    });
  },

  setStatus(status) {
    const { me } = get();
    if (!wiring || !me) return;
    wiring.status = status;
    wiring.channel.send({ t: 'status', ...status });
    set((state) => ({ people: { ...state.people, [me]: status } }));
  },

  reset() {
    if (leaving) clearTimeout(leaving);
    leaving = null;
    if (wiring) end('left');
    set(initial);
  },
}));

/** Voices of the room as they come and go, for the voice chat's players. */
export const roomVoices = (() => {
  const listeners = new Set<(from: string, stream: MediaStream | null) => void>();
  return {
    emit(from: string, stream: MediaStream | null) {
      for (const listener of listeners) listener(from, stream);
    },
    on(listener: (from: string, stream: MediaStream | null) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
})();

/** The microphone's sound to everyone in the room (null: no more). */
export function shareMicrophone(stream: MediaStream | null): void {
  wiring?.mesh?.setMicrophone(stream);
}
