import type { RoomEvent } from '@ssb/collab';
import { createPage, defaultTokens } from '@ssb/schema';
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { createHub } from '../mocks/realtime/hub';
import { signUp } from '../supabase/auth';
import { respondToRequest, sendFriendRequest } from '../supabase/friends';
import { addSteps, createRoom, inviteToRoom } from '../supabase/rooms';
import { memoryChannels } from '../test/memoryRooms';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { channels } from './roomChannel';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const summary = () => document.querySelector('.sketch-summary')?.textContent ?? '';

/**
 * Ana's room with her page, the demo account invited (and signed in), and Ana's browser in it.
 * `before`: steps the demo account drew in the room on an earlier visit.
 */
async function anasRoom(
  before: { seq: number; change: Extract<RoomEvent, { t: 'step' }>['change'] }[] = [],
) {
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
  const room = await createRoom({
    title: 'Нашата скица',
    page: createPage({ id: 'home', title: 'Начало' }),
    site: { settings: { name: 'Сайтът на Ана', language: 'bg' }, tokens: defaultTokens, pages: [] },
    width: 1280,
    height: 2000,
  });
  await inviteToRoom(room.id, [demoUserId]);
  loginAsDemo();
  if (before.length > 0) {
    // The demo account was in the room before and drew this.
    const { joinRoom } = await import('../supabase/rooms');
    await joinRoom(room.id);
    await addSteps(room.id, 'sketch', before);
  }

  const hub = createHub(() => true);
  channels.open = memoryChannels(hub);
  const channel = await memoryChannels(hub)(room.id, ana.id);
  const received: RoomEvent[] = [];
  channel.onEvent((event) => received.push(event));
  const rendered = renderApp(`/rooms/${room.id}`);
  const sketch = await screen.findByRole('region', { name: 'Скицата' });
  return { ...rendered, sketch, channel, received, anaId: ana.id };
}

describe("the sketch in a friend's room", () => {
  it('draws with the owner: my shapes go to them, theirs stay theirs', async () => {
    const { user, sketch, channel, received } = await anasRoom();
    // Gestures change the owner's page: a guest has none.
    expect(within(sketch).queryByRole('radio', { name: /Жест/ })).toBeNull();
    expect(within(sketch).getByRole('radio', { name: 'Молив' })).toBeChecked();

    const palette = within(sketch).getByRole('region', { name: 'Готови фигури' });
    await user.click(within(palette).getByRole('button', { name: 'Текст' }));
    await waitFor(() =>
      expect(received).toContainEqual(
        expect.objectContaining({
          t: 'step',
          surface: 'sketch',
          change: expect.objectContaining({ kind: 'sketch-shapes' }),
        }),
      ),
    );

    channel.send({
      t: 'step',
      surface: 'sketch',
      seq: 0,
      change: {
        kind: 'sketch-shapes',
        shapes: [{ id: 'ana-b', kind: 'button', x: 100, y: 100, width: 200, height: 60 }],
      },
    });
    const hers = await within(sketch).findByRole('button', { name: /^Бутон, / });
    await waitFor(() => expect(summary()).toMatch(/Нарисували са: вие – 1, Ана Иванова – 1\.$/));
    hers.focus();
    await user.keyboard('{Delete}');
    await waitFor(() =>
      expect(liveText()).toBe('Това е на Ана Иванова и само Ана Иванова може да го променя.'),
    );

    // Undo is mine: my shape goes, hers stays.
    await user.click(within(sketch).getByRole('button', { name: 'Отмени' }));
    await waitFor(() =>
      expect(within(sketch).queryByRole('button', { name: /^Текст, / })).toBeNull(),
    );
    expect(within(sketch).getByRole('button', { name: /^Бутон, / })).toBeInTheDocument();
  });

  it('comes back to what I drew in the room before, and it is still mine', async () => {
    const { user, sketch, received } = await anasRoom([
      {
        seq: 0,
        change: {
          kind: 'sketch-shapes',
          shapes: [{ id: 'mine-1', kind: 'image', x: 0, y: 0, width: 300, height: 200 }],
        },
      },
    ]);
    const mine = await within(sketch).findByRole('button', { name: /^Снимка, / });
    mine.focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() =>
      expect(received).toContainEqual({
        t: 'step',
        surface: 'sketch',
        seq: 1,
        change: {
          kind: 'sketch-shapes',
          shapes: [{ id: 'mine-1', kind: 'image', x: 10, y: 0, width: 300, height: 200 }],
        },
      }),
    );
    // Nothing else of mine went: coming in sent nothing.
    expect(received.filter((event) => event.t === 'step')).toHaveLength(1);
  });
});
