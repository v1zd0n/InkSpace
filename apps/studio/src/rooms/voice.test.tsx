import type { RoomEvent } from '@ssb/collab';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { createHub } from '../mocks/realtime/hub';
import { signUp } from '../supabase/auth';
import { respondToRequest, sendFriendRequest } from '../supabase/friends';
import { createRoom, inviteToRoom } from '../supabase/rooms';
import {
  FakeRecognition,
  installFakeRecognition,
  removeFakeRecognition,
} from '../test/fakeRecognition';
import { memoryChannels } from '../test/memoryRooms';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { mockSupabase } from '../test/server';
import { channels } from './roomChannel';
import { roomVoices } from './roomSession';
import { loudness, useVoice } from './voice';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** A microphone of the test: a track that can be muted and stopped. */
function fakeMicrophone() {
  const track = { enabled: true, stop: vi.fn(), kind: 'audio' };
  // A stream of the test's window (it checks what a player is given), with the test's track.
  const stream = Object.assign(new MediaStream(), {
    getTracks: () => [track],
    getAudioTracks: () => [track],
  }) as unknown as MediaStream;
  return { track, stream };
}

let getUserMedia = vi.fn();
beforeEach(() => {
  getUserMedia = vi.fn();
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });
});
afterEach(() => {
  useVoice.getState().reset();
  removeFakeRecognition();
});

/** Ana's room with the demo account in it (from /rooms/:id), and Ana's browser as a channel. */
async function inAnasRoom() {
  const { user: ana } = await signUp({
    name: 'Ана Иванова',
    username: 'ana',
    email: 'ana@primer.bg',
    password: 'dobra-parola',
  });
  await sendFriendRequest('demo');
  loginAsDemo();
  await respondToRequest(ana.id, true);
  loginAs(ana.id);
  const room = await createRoom({ title: 'Нашата рисунка', width: 800, height: 600 });
  await inviteToRoom(room.id, [demoUserId]);
  loginAsDemo();
  const hub = createHub(() => true);
  channels.open = memoryChannels(hub);
  const channel = await memoryChannels(hub)(room.id, ana.id);
  const received: RoomEvent[] = [];
  channel.onEvent((event) => received.push(event));
  const rendered = renderApp(`/rooms/${room.id}`);
  const voice = await screen.findByRole('region', { name: 'Разговор' });
  return { ...rendered, voice, channel, received, anaId: ana.id };
}

describe('loudness', () => {
  it('is the root mean square of the sound', () => {
    expect(loudness([])).toBe(0);
    expect(loudness([0, 0, 0])).toBe(0);
    expect(loudness([0.5, -0.5])).toBeCloseTo(0.5);
  });
});

describe('the voice chat of a room', () => {
  it('joins with the microphone, mutes it and leaves, and the others see each', async () => {
    const { user, voice, received } = await inAnasRoom();
    const { track, stream } = fakeMicrophone();
    getUserMedia.mockResolvedValue(stream);

    await user.click(within(voice).getByRole('button', { name: 'Включи се в разговора' }));
    await waitFor(() => expect(liveText()).toBe('Включихте се в разговора.'));
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: expect.objectContaining({ echoCancellation: true }),
    });
    expect(received).toContainEqual(
      expect.objectContaining({ t: 'status', voice: { on: true, muted: false } }),
    );
    const people = screen.getByRole('region', { name: 'В стаята' });
    expect(within(people).getByText(/в разговора/)).toBeVisible();

    const mute = within(voice).getByRole('button', { name: 'Заглуши микрофона' });
    expect(mute).toHaveAttribute('aria-pressed', 'false');
    await user.click(mute);
    expect(mute).toHaveAttribute('aria-pressed', 'true');
    expect(track.enabled).toBe(false);
    await waitFor(() => expect(liveText()).toBe('Микрофонът е заглушен.'));
    expect(received).toContainEqual(
      expect.objectContaining({ t: 'status', voice: { on: true, muted: true } }),
    );
    expect(within(people).getByText(/без микрофон/)).toBeVisible();

    await user.click(within(voice).getByRole('button', { name: 'Излез от разговора' }));
    expect(track.stop).toHaveBeenCalled();
    await waitFor(() => expect(liveText()).toBe('Излязохте от разговора.'));
    expect(within(voice).getByRole('button', { name: 'Включи се в разговора' })).toBeVisible();
  });

  it('says why the microphone did not come', async () => {
    const { user, voice } = await inAnasRoom();
    getUserMedia.mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    await user.click(within(voice).getByRole('button', { name: 'Включи се в разговора' }));
    expect(await within(voice).findByRole('alert')).toHaveTextContent(
      /Браузърът не позволи микрофона/,
    );
  });

  it("plays a friend's voice with a loudness of its own", async () => {
    const { user, voice, anaId } = await inAnasRoom();
    roomVoices.emit(anaId, fakeMicrophone().stream);
    await user.click(await within(voice).findByRole('button', { name: 'Настройки на разговора' }));
    const loud = await within(voice).findByRole('slider', { name: 'Сила на звука: Ана Иванова' });
    expect(loud).toHaveValue('100');
    fireEvent.change(loud, { target: { value: '60' } });
    await waitFor(() => expect(useVoice.getState().volumes[anaId]).toBe(0.6));
    expect(loud).toHaveAttribute('aria-valuetext', '60 %');
    roomVoices.emit(anaId, null);
    await waitFor(() => expect(within(voice).queryByRole('slider')).toBeNull());
  });

  it('writes down what I say for the others, and shows what they say', async () => {
    installFakeRecognition();
    const { user, voice, channel, received } = await inAnasRoom();
    getUserMedia.mockResolvedValue(fakeMicrophone().stream);
    await user.click(within(voice).getByRole('button', { name: 'Включи се в разговора' }));
    await user.click(within(voice).getByRole('button', { name: 'Настройки на разговора' }));
    const captions = await within(voice).findByRole('switch', { name: 'Живи надписи' });
    expect(captions).toHaveAccessibleDescription(/минава през Google/);
    await user.click(captions);
    await waitFor(() => expect(liveText()).toBe('Живите надписи са включени.'));

    FakeRecognition.latest().hear('Нарисувай слънце');
    await waitFor(() =>
      expect(received).toContainEqual({ t: 'caption', text: 'Нарисувай слънце', final: true }),
    );
    // The phrase is kept in the chat, as said aloud.
    await waitFor(() =>
      expect(mockSupabase.state.rooms.messages.at(-1)).toMatchObject({
        kind: 'caption',
        body: 'Нарисувай слънце',
      }),
    );

    channel.send({ t: 'caption', text: 'Добре, а аз небето', final: false });
    const overlay = await screen.findByRole('group', { name: 'Казва се сега' });
    expect(overlay.closest('.sketch-stage')).not.toBeNull();
    expect(within(overlay).getByText('Ана Иванова: Добре, а аз небето')).toBeVisible();
    channel.send({ t: 'caption', text: 'Добре, а аз небето', final: true });
    expect(within(overlay).getByText('Ана Иванова: Добре, а аз небето')).toBeVisible();
    channel.send({ t: 'caption', text: '', final: true });
    await waitFor(() => expect(within(overlay).queryByText(/небето/)).toBeNull());
  });
});
