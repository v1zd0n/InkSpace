import 'fake-indexeddb/auto';

import type { RoomEvent } from '@ssb/collab';
import { createPage, defaultTokens } from '@ssb/schema';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { createHub } from '../mocks/realtime/hub';
import { setSiteMeasureForTests } from '../paint/site/SiteBackdrop';
import { signUp } from '../supabase/auth';
import { respondToRequest, sendFriendRequest } from '../supabase/friends';
import { createRoom, inviteToRoom } from '../supabase/rooms';
import { installFakeCanvas } from '../test/fakeCanvas';
import { memoryChannels } from '../test/memoryRooms';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { channels } from './roomChannel';
import { useRoom } from './roomSession';

let uninstall: () => void = () => undefined;
let restoreMeasure: () => void = () => undefined;
beforeEach(() => {
  uninstall = installFakeCanvas();
  restoreMeasure = setSiteMeasureForTests(() => ({ height: 900, bands: [] }));
});
afterEach(() => {
  cleanup();
  useRoom.getState().reset();
  restoreMeasure();
  uninstall();
});

/** Ana's room with her page; the demo account comes in from /rooms/:id; Ana's browser is a channel. */
async function anasRoom() {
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
    title: 'Нашата рисунка',
    page: createPage({ id: 'home', title: 'Начало' }),
    site: { settings: { name: 'Сайтът на Ана', language: 'bg' }, tokens: defaultTokens, pages: [] },
    width: 1280,
    height: 900,
  });
  await inviteToRoom(room.id, [demoUserId]);
  loginAsDemo();
  const hub = createHub(() => true);
  channels.open = memoryChannels(hub);
  const channel = await memoryChannels(hub)(room.id, ana.id);
  const received: RoomEvent[] = [];
  channel.onEvent((event) => received.push(event));
  const rendered = renderApp(`/rooms/${room.id}`);
  await screen.findByRole('region', { name: 'Скицата' });
  return { ...rendered, channel, received };
}

describe("the painting in a friend's room", () => {
  it('paints on the shared drawing over the owner’s page and shows their cursor', async () => {
    const { user, channel, received } = await anasRoom();
    const tabs = screen.getByRole('tablist', { name: 'Какво рисувате' });
    await user.click(within(tabs).getByRole('tab', { name: 'Рисунката' }));
    const painting = await screen.findByRole('region', { name: 'Рисунката' });
    // Only the open one is there: the others see I paint.
    expect(screen.queryByRole('region', { name: 'Скицата' })).toBeNull();
    await waitFor(() =>
      expect(received).toContainEqual(expect.objectContaining({ t: 'status', surface: 'paint' })),
    );
    await waitFor(() =>
      expect(painting.querySelector('.paint-stage__surface')).not.toHaveAttribute('aria-busy'),
    );

    const cursor = within(painting).getByRole('button', { name: 'Курсор за рисуване' });
    cursor.focus();
    await user.keyboard(' {ArrowRight}{ArrowRight} ');
    await waitFor(() =>
      expect(received).toContainEqual(
        expect.objectContaining({
          t: 'step',
          surface: 'paint',
          change: expect.objectContaining({ kind: 'paint-ops' }),
        }),
      ),
    );

    channel.send({
      t: 'live',
      surface: 'paint',
      cursor: { x: 100, y: 100 },
    });
    await waitFor(() =>
      expect(painting.querySelector('.live-sketcher')).toHaveTextContent('Ана Иванова'),
    );
    expect(within(painting).getByRole('button', { name: 'Изтегли картинката' })).toBeVisible();
  });
});
