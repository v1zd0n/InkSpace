import 'fake-indexeddb/auto';

import type { RoomEvent } from '@ssb/collab';
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createHub } from '../mocks/realtime/hub';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { paintingStorage } from '../paint/paintingStorage';
import { setSiteMeasureForTests } from '../paint/site/SiteBackdrop';
import { signUp } from '../supabase/auth';
import { respondToRequest, sendFriendRequest } from '../supabase/friends';
import { createRoom, inviteToRoom, joinRoom } from '../supabase/rooms';
import { installFakeCanvas } from '../test/fakeCanvas';
import { memoryChannels } from '../test/memoryRooms';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { channels } from './roomChannel';
import { useRoom } from './roomSession';

let uninstall: () => void = () => undefined;
let restoreMeasure: () => void = () => undefined;
beforeEach(async () => {
  uninstall = installFakeCanvas();
  for (const item of await paintingStorage.list('demo-blog')) {
    await paintingStorage.remove('demo-blog', item.id);
  }
  // No layout engine here: every section is 500 px high, under a 100 px menu.
  restoreMeasure = setSiteMeasureForTests((_doc, ids) => ({
    height: 100 + ids.length * 500 + 200,
    bands: ids.map((id, index) => ({ id, top: 100 + index * 500, height: 500 })),
  }));
});
afterEach(() => {
  // The painting is let go (and what it keeps is read) while the canvas still works.
  cleanup();
  useRoom.getState().reset();
  restoreMeasure();
  uninstall();
});

/** The demo account paints over its blog in a room with Ana, whose browser is a channel. */
async function paintWithAna() {
  const { user: ana } = await signUp({
    name: 'Ана Иванова',
    username: 'ana',
    email: 'ana@primer.bg',
    password: 'dobra-parola',
  });
  await sendFriendRequest('demo');
  loginAsDemo();
  await respondToRequest(ana.id, true);
  const room = await createRoom({
    title: 'Рисунка',
    projectId: 'demo-blog',
    width: 1280,
    height: 1300,
  });
  await inviteToRoom(room.id, [ana.id]);
  loginAs(ana.id);
  await joinRoom(room.id);
  loginAsDemo();

  const hub = createHub(() => true);
  channels.open = memoryChannels(hub);
  const channel = await memoryChannels(hub)(room.id, ana.id);
  const received: RoomEvent[] = [];
  channel.onEvent((event) => received.push(event));
  const steps = () =>
    received.flatMap((event) =>
      event.t === 'step' && event.surface === 'paint' ? [event.change] : [],
    );

  const rendered = renderApp(`/p/demo-blog/edit?mode=paint&room=${room.id}`);
  await screen.findByRole('heading', { level: 1, name: 'Рисунка за „Моят блог“' });
  await screen.findByText('Всичко е запазено в сайта.');
  await waitFor(() => expect(useRoom.getState().phase).toBe('live'));
  await waitFor(() =>
    expect(document.querySelector('.paint-stage__surface')).not.toHaveAttribute('aria-busy'),
  );
  const cursor = screen.getByRole('button', { name: 'Курсор за рисуване' });
  return { ...rendered, cursor, channel, received, steps, roomId: room.id };
}

const alphaAt = (x: number, y: number) => {
  const engine = usePaintBridge.getState().engine!;
  return engine.bandPixels(y, 1).data[x * 4 + 3];
};

describe('painting together over the site', () => {
  it('sends my strokes and preserves a friend’s unrelated paint when I undo', async () => {
    const { user, cursor, channel, received, steps } = await paintWithAna();
    expect(received).toContainEqual(expect.objectContaining({ t: 'status', surface: 'paint' }));

    cursor.focus();
    await user.keyboard(' {ArrowRight}{ArrowRight} ');
    await waitFor(() =>
      expect(steps()).toContainEqual(expect.objectContaining({ kind: 'paint-ops' })),
    );
    // The end of the stroke is said too, so its preview goes.
    expect(received).toContainEqual(
      expect.objectContaining({ t: 'live', surface: 'paint', done: true }),
    );

    channel.send({
      t: 'step',
      surface: 'paint',
      seq: 0,
      change: {
        kind: 'paint-ops',
        ops: [{ kind: 'dot', x: 300, y: 300, radius: 4, color: '#1d6fb8' }],
      },
    });
    await waitFor(() => expect(alphaAt(300, 300)).toBe(255));
    // Undo preserves a friend's unrelated changes.
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(steps().at(-1)).toMatchObject({ kind: 'paint-patch' }));
    expect(alphaAt(300, 300)).toBe(255);
  });

  it('draws over a friend, erases both people’s paint, and keeps the remaining ink on close', async () => {
    const { channel, steps } = await paintWithAna();
    const engine = usePaintBridge.getState().engine!;
    const point = { x: 300, y: 300 };
    const kept = { x: 340, y: 300 };
    channel.send({
      t: 'step',
      surface: 'paint',
      seq: 0,
      change: {
        kind: 'paint-ops',
        order: 2,
        ops: [point, kept].map(({ x, y }) => ({ kind: 'dot', x, y, radius: 4, color: '#1d6fb8' })),
      },
    });
    await waitFor(() => expect(engine.colorAt(point)).toBe('#1d6fb8'));
    engine.setOptions({
      ...engine.options,
      tool: 'brush',
      paint: { color: '#d9412f', size: 12, opacity: 1 },
    });
    engine.press(point);
    engine.release(point);
    await waitFor(() => expect(engine.colorAt(point)).toBe('#d9412f'));
    engine.setOptions({ ...engine.options, tool: 'eraser' });
    engine.press(point);
    engine.release(point);
    await waitFor(() => expect(alphaAt(point.x, point.y)).toBe(0));
    expect(steps().at(-1)).toMatchObject({ kind: 'paint-ops', order: 4 });
    await useRoom.getState().close();
    expect(useRoom.getState().phase).toBe('ended');
    expect(engine.colorAt(kept)).toBe('#1d6fb8');
    expect(alphaAt(point.x, point.y)).toBe(0);
  });

  it('shows where a friend is painting, with their name', async () => {
    const { channel } = await paintWithAna();
    const canvas = document.querySelector<HTMLCanvasElement>('.paint-stage__canvas')!;
    const previewAlpha = () => canvas.getContext('2d')!.getImageData(200, 150, 1, 1).data[3];
    channel.send({
      t: 'live',
      surface: 'paint',
      cursor: { x: 200, y: 150 },
      ops: [{ kind: 'dot', x: 200, y: 150, radius: 3, color: '#1d6fb8' }],
    });
    await waitFor(() =>
      expect(document.querySelector('.live-sketcher')).toHaveTextContent('Ана Иванова'),
    );
    // What she paints right now is seen at once, before it is a step.
    await waitFor(() => expect(previewAlpha()).toBe(255));
    expect(alphaAt(200, 150)).toBe(0);
    channel.send({ t: 'live', surface: 'paint', cursor: null, done: true });
    await waitFor(() => expect(document.querySelector('.live-sketcher')).toBeNull());
    await waitFor(() => expect(previewAlpha()).toBe(0));
  });
});
