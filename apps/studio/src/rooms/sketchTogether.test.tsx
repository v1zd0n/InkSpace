import type { RoomEvent } from '@ssb/collab';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useEditorStore } from '../editor/editorStore';
import { createHub } from '../mocks/realtime/hub';
import { setSiteMeasureForTests } from '../paint/site/SiteBackdrop';
import { signUp } from '../supabase/auth';
import { respondToRequest, sendFriendRequest } from '../supabase/friends';
import { createRoom, inviteToRoom, joinRoom } from '../supabase/rooms';
import { memoryChannels } from '../test/memoryRooms';
import { loginAs, loginAsDemo, renderApp } from '../test/renderApp';
import { channels } from './roomChannel';
import { useRoom } from './roomSession';

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const summary = () => document.querySelector('.sketch-summary')?.textContent ?? '';

// No layout engine here: each block at the top of the page is 600 px high.
let restoreMeasure: () => void = () => undefined;
beforeEach(() => {
  restoreMeasure = setSiteMeasureForTests((_doc, ids) => {
    const root = useEditorStore.getState().page!.root;
    const bands = root.children.map((block, index) => ({
      id: block.id,
      top: index * 600,
      height: 600,
    }));
    return {
      height: root.children.length * 600,
      bands: bands.filter((band) => ids.includes(band.id)),
    };
  });
});
afterEach(() => restoreMeasure());

/**
 * The demo account's room of its blog, with Ana in it, and Ana's browser (a channel of the hub):
 * what reaches her, and her way to send.
 */
async function sketchWithAna() {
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
    title: 'Скица',
    projectId: 'demo-blog',
    width: 1280,
    height: 2000,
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
  let seq = 0;
  const step = (change: Extract<RoomEvent, { t: 'step' }>['change']) =>
    channel.send({ t: 'step', surface: 'sketch', seq: seq++, change });
  const steps = () =>
    received.flatMap((event) =>
      event.t === 'step' && event.surface === 'sketch' ? [event.change] : [],
    );

  const rendered = renderApp(`/p/demo-blog/edit?mode=sketch&room=${room.id}`);
  await screen.findByRole('heading', { level: 1, name: 'Скица на „Моят блог“' });
  await waitFor(() => expect(useRoom.getState().phase).toBe('live'));
  await waitFor(() =>
    expect(document.querySelector('.sketch-desk[data-site="ready"]')).not.toBeNull(),
  );
  const palette = screen.getByRole('region', { name: 'Готови фигури' });
  return { ...rendered, palette, channel, received, step, steps };
}

const anasHeading = {
  kind: 'sketch-shapes' as const,
  shapes: [{ id: 'ana-h', kind: 'heading' as const, x: 100, y: 1900, width: 600, height: 80 }],
};

describe('the sketch drawn together', () => {
  it("shows a friend's shapes, sends mine, and leaves theirs to them", async () => {
    const { user, palette, received, step, steps } = await sketchWithAna();
    // I am sketching: the others see it beside my name.
    expect(received).toContainEqual(expect.objectContaining({ t: 'status', surface: 'sketch' }));

    step(anasHeading);
    const hers = await screen.findByRole('button', { name: /^Заглавие, / });
    await waitFor(() => expect(summary()).toMatch(/Нарисували са: Ана Иванова – 1\.$/));
    hers.focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() =>
      expect(liveText()).toBe('Това е на Ана Иванова и само Ана Иванова може да го променя.'),
    );
    await user.keyboard('{Delete}');
    expect(screen.getByRole('button', { name: /^Заглавие, / })).toBeInTheDocument();

    await user.click(within(palette).getByRole('button', { name: 'Бутон' }));
    await waitFor(() =>
      expect(steps()).toContainEqual(
        expect.objectContaining({
          kind: 'sketch-shapes',
          shapes: [expect.objectContaining({ kind: 'button' })],
        }),
      ),
    );
    await waitFor(() => expect(summary()).toMatch(/Ана Иванова – 1, вие – 1\.$/));

    // She takes hers away: it goes here too.
    step({ kind: 'sketch-remove', ids: ['ana-h'] });
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Заглавие, / })).toBeNull());
  });

  it('shows what a friend is drawing right now, with their name', async () => {
    const { channel } = await sketchWithAna();
    const stroke = {
      id: 'live-1',
      pointer: 'pen' as const,
      points: [
        [10, 10, 1, 0.5],
        [40, 30, 2, 0.5],
      ] as [number, number, number, number][],
    };
    channel.send({ t: 'live', surface: 'sketch', cursor: { x: 40, y: 30 }, stroke });
    const name = await waitFor(() => {
      const label = document.querySelector('.live-sketcher');
      expect(label).toHaveTextContent('Ана Иванова');
      return label;
    });
    expect(name?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(document.querySelector('.live-sketchers polyline')).toHaveAttribute(
      'points',
      '10,10 40,30',
    );
    channel.send({ t: 'live', surface: 'sketch', cursor: null, done: true });
    await waitFor(() => expect(document.querySelector('.live-sketcher')).toBeNull());
  });

  it("turns everyone's drawing into blocks, and undoing brings it all back", async () => {
    const { user, palette, step, steps } = await sketchWithAna();
    step(anasHeading);
    await screen.findByRole('button', { name: /^Заглавие, / });
    await user.click(within(palette).getByRole('button', { name: 'Бутон' }));

    await user.click(screen.getByRole('button', { name: 'Превърни в блокове' }));
    await waitFor(() => expect(summary()).toBe('Листът е празен.'));
    await waitFor(() => expect(steps()).toContainEqual({ kind: 'sketch-remove', ids: ['ana-h'] }));

    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(summary()).toMatch(/2 фигури/));
    // Hers comes back as mine (the owner took it), for everyone.
    await waitFor(() =>
      expect(steps().at(-1)).toEqual(
        expect.objectContaining({
          kind: 'sketch-shapes',
          shapes: expect.arrayContaining([expect.objectContaining({ id: 'ana-h' })]),
        }),
      ),
    );
  });

  it('a guest cannot take my drawing away', async () => {
    const { user, palette, step, steps } = await sketchWithAna();
    await user.click(within(palette).getByRole('button', { name: 'Бутон' }));
    await waitFor(() => expect(steps()).toHaveLength(1));
    const [placed] = steps();
    const id = placed?.kind === 'sketch-shapes' ? placed.shapes[0]?.id : undefined;
    step({ kind: 'sketch-remove', ids: [id ?? ''] });
    await waitFor(() => expect(summary()).toMatch(/1 фигура/));
    expect(screen.getByRole('button', { name: /^Бутон, / })).toBeInTheDocument();
  });
});
