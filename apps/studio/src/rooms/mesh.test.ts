import type { RoomEvent } from '@ssb/collab';
import { waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createHub } from '../mocks/realtime/hub';
import { fakeConnection } from '../test/fakeRtc';
import { memoryChannels } from '../test/memoryRooms';
import { iceServers, Mesh } from './mesh';

const live: RoomEvent = { t: 'live', surface: 'paint', cursor: { x: 10, y: 20 } };

/** Two people of a room, each with their mesh, connected through a hub in memory. */
async function twoPeople() {
  const open = memoryChannels(createHub(() => true));
  const people = await Promise.all(
    ['ana', 'boris'].map(async (me) => {
      const channel = await open('room-1', me);
      const data: [string, RoomEvent][] = [];
      const voices: [string, MediaStream | null][] = [];
      const mesh = new Mesh({
        me,
        channel,
        iceServers: [],
        onData: (from, event) => data.push([from, event]),
        onVoice: (from, stream) => voices.push([from, stream]),
        createConnection: fakeConnection,
      });
      channel.onPresence((here) => mesh.update(here));
      return { me, channel, mesh, data, voices };
    }),
  );
  return people as [(typeof people)[0], (typeof people)[0]];
}

describe('the mesh of a room', () => {
  it('connects everyone directly, though both start at once, and carries live events', async () => {
    const [ana, boris] = await twoPeople();
    await waitFor(() => expect(ana.mesh.connected()).toEqual(['boris']));
    await waitFor(() => expect(boris.mesh.connected()).toEqual(['ana']));

    expect(ana.mesh.sendData(live)).toEqual(['boris']);
    await waitFor(() => expect(boris.data).toEqual([['ana', live]]));
    // What is not an event never arrives.
    expect(ana.data).toEqual([]);
  });

  it('brings the voice once someone turns their microphone on, and lets go of who left', async () => {
    const [ana, boris] = await twoPeople();
    await waitFor(() => expect(ana.mesh.connected()).toEqual(['boris']));
    const track = { kind: 'audio' } as MediaStreamTrack;
    const stream = { id: 'ana-voice', getAudioTracks: () => [track] } as unknown as MediaStream;
    ana.mesh.setMicrophone(stream);
    await waitFor(() => expect(boris.voices).toContainEqual(['ana', stream]));

    boris.mesh.update(['boris']);
    expect(boris.voices.at(-1)).toEqual(['ana', null]);
    expect(boris.mesh.connected()).toEqual([]);
    ana.mesh.close();
    boris.mesh.close();
  });

  it('uses the public STUN servers, and a TURN server when .env names one', () => {
    expect(iceServers({})).toEqual([
      { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] },
    ]);
    const withTurn = iceServers({
      VITE_TURN_URLS: 'turn:turn.example.org:3478, turns:turn.example.org:5349',
      VITE_TURN_USERNAME: 'u',
      VITE_TURN_CREDENTIAL: 'c',
    });
    expect(withTurn[1]).toEqual({
      urls: ['turn:turn.example.org:3478', 'turns:turn.example.org:5349'],
      username: 'u',
      credential: 'c',
    });
    vi.restoreAllMocks();
  });
});
