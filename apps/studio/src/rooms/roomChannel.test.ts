import type { RoomEvent } from '@ssb/collab';
import { describe, expect, it } from 'vitest';

import { channelListeners } from './roomChannel';

const cursor: RoomEvent = { t: 'live', surface: 'paint', cursor: { x: 1, y: 2 } };

describe('channelListeners', () => {
  it('gives only checked events, with who sent them', () => {
    const listeners = channelListeners();
    const got: [RoomEvent, string][] = [];
    listeners.onEvent((event, from) => got.push([event, from]));
    listeners.event(cursor, 'ana');
    listeners.event({ t: 'live', surface: 'paint', cursor: { x: 'far' } }, 'ana');
    listeners.event({ t: 'nonsense' }, 'ana');
    expect(got).toEqual([[cursor, 'ana']]);
  });

  it('keeps what came before anyone listened, for every listener of that first turn', async () => {
    const listeners = channelListeners();
    listeners.event(cursor, 'ana');
    const room: string[] = [];
    const connections: string[] = [];
    listeners.onEvent((_event, from) => room.push(from));
    listeners.onEvent((_event, from) => connections.push(from));
    expect(room).toEqual(['ana']);
    expect(connections).toEqual(['ana']);

    await Promise.resolve();
    const later: string[] = [];
    listeners.onEvent((_event, from) => later.push(from));
    listeners.event(cursor, 'boris');
    expect(later).toEqual(['boris']);
    expect(room).toEqual(['ana', 'boris']);
  });

  it('tells who is here at once and on every change, until cleared', () => {
    const listeners = channelListeners();
    listeners.presence(['ana']);
    const seen: string[][] = [];
    listeners.onPresence((here) => seen.push(here));
    listeners.presence(['ana', 'boris']);
    listeners.clear();
    listeners.presence([]);
    expect(seen).toEqual([['ana'], ['ana', 'boris']]);
  });
});
