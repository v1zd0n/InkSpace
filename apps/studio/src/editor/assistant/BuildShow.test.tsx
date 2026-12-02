import { applyOp, createBlock, createPage } from '@ssb/schema';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useEditorStore } from '../editorStore';
import { useAssistantStore } from './assistantStore';
import {
  BuildShowBar,
  BuildShowCursor,
  BuildShowPlayer,
  crewKinds,
  crewPlaces,
  cursorPoint,
  isActFrame,
  ProposalShowStarter,
  showApplied,
  showPoint,
  showSiteBuilt,
  stepAnnouncement,
} from './BuildShow';
import { type ShowFrame, useBuildShow } from './buildShowFrames';

const { announce } = vi.hoisted(() => ({ announce: vi.fn() }));
vi.mock('@ssb/a11y', async (original) => ({
  ...(await original<typeof import('@ssb/a11y')>()),
  announce,
}));

const page = createPage({
  id: 'home',
  title: 'Начало',
  children: [
    createBlock('section', {
      id: 'hero',
      children: [createBlock('heading', { id: 'title', props: { text: 'Здравей', level: 1 } })],
    }),
  ],
});

const proposal = {
  id: 'p1',
  pageId: 'home',
  baseVersion: 1,
  operations: [
    {
      type: 'insert' as const,
      parentId: 'hero',
      index: 1,
      block: createBlock('text', { id: 'about', props: { text: 'Пека хляб всяка сутрин' } }),
    },
    { type: 'updateProps' as const, id: 'title', patch: { text: 'Пекарна' } },
  ],
};

const frame = (step: number, id: string | null): ShowFrame => ({
  step,
  applied: step,
  partial: null,
  kind: 'add',
  cursor: { id, edge: 'center' },
  duration: 100,
  still: false,
});

const boxes = [{ id: 'title', x: 10, y: 20, width: 400, height: 60 }];

beforeEach(() => {
  vi.useFakeTimers();
  announce.mockClear();
  useBuildShow.getState().reset();
  useAssistantStore.getState().reset();
  delete document.documentElement.dataset.motion;
});
afterEach(() => {
  vi.useRealTimers();
  delete document.documentElement.dataset.motion;
});

describe('words and places of the show', () => {
  it('says a step only on its first frame', () => {
    const frames = [frame(0, 'a'), frame(0, 'a'), frame(1, 'b')];
    const sentences = ['Добавя.', 'Пише.'];
    expect(stepAnnouncement(frames, 0, sentences)).toEqual({ step: 1, total: 2, text: 'Добавя.' });
    expect(stepAnnouncement(frames, 1, sentences)).toBeNull();
    expect(stepAnnouncement(frames, 2, sentences)).toEqual({ step: 2, total: 2, text: 'Пише.' });
    expect(stepAnnouncement(frames, 5, sentences)).toBeNull();
  });

  it('puts the cursor on the block, its edges, or the top of the page', () => {
    expect(cursorPoint({ id: 'title', edge: 'center' }, boxes)).toEqual({ x: 170, y: 50 });
    expect(cursorPoint({ id: 'title', edge: 'top' }, boxes)).toEqual({ x: 170, y: 28 });
    expect(cursorPoint({ id: 'title', edge: 'bottom' }, boxes)).toEqual({ x: 170, y: 80 });
    expect(cursorPoint({ id: null, edge: 'top' }, boxes)).toEqual({ x: 48, y: 24 });
    expect(cursorPoint({ id: 'gone', edge: 'center' }, boxes)).toBeNull();
  });

  it('keeps the cursor where it was when its block is not laid out', () => {
    const frames = [frame(0, 'title'), frame(1, 'gone')];
    expect(showPoint(frames, 1, boxes)).toEqual({ x: 170, y: 50 });
    expect(showPoint([frame(0, 'gone')], 0, boxes)).toEqual({ x: 48, y: 24 });
  });
});

describe('the crew of cursors', () => {
  it('has a cursor for each kind of work in the show, and helpers up to four', () => {
    const frames = [frame(0, 'a'), { ...frame(1, 'b'), kind: 'paint' as const }];
    expect(crewKinds(frames)).toEqual(['add', 'paint', 'type', 'move']);
    const many = (['tune', 'remove', 'move', 'type', 'add'] as const).map((kind, step) => ({
      ...frame(step, 'a'),
      kind,
    }));
    expect(crewKinds(many)).toEqual(['tune', 'remove', 'move', 'type', 'add']);
  });

  it('puts the worker at the work and the others in their own places around it', () => {
    const places = crewPlaces(['add', 'type', 'paint', 'move'], 'type');
    expect(places.filter((place) => place.active)).toEqual([
      { kind: 'type', active: true, offset: { x: 0, y: 0 } },
    ]);
    const waiting = places.filter((place) => !place.active).map((place) => place.offset);
    expect(waiting).toHaveLength(3);
    expect(new Set(waiting.map((spot) => `${spot.x},${spot.y}`)).size).toBe(3);
  });

  it('clicks when the work is done, not while going there or typing', () => {
    expect(isActFrame({ ...frame(0, 'a'), applied: 1 })).toBe(true);
    expect(isActFrame(frame(0, 'a'))).toBe(false);
    expect(isActFrame({ ...frame(0, 'a'), partial: { type: 'remove', id: 'a' }, applied: 0 })).toBe(
      false,
    );
  });

  it('shows the waiting helpers with their names and the worker with its work', () => {
    useBuildShow
      .getState()
      .start(
        { id: 'c', pageId: 'home', base: page, ops: proposal.operations, sentences: ['a', 'b'] },
        false,
      );
    render(<BuildShowCursor boxes={boxes} />);
    const cursors = [...document.querySelectorAll<HTMLElement>('.build-show-cursor')];
    expect(cursors.length).toBeGreaterThanOrEqual(4);
    expect(cursors.filter((cursor) => cursor.dataset.active === 'true')).toHaveLength(1);
    const labels = cursors.map((cursor) => cursor.textContent);
    expect(labels).toContain('Добавя блок');
    expect(labels).toContain('Художник');
    expect(document.querySelector('.build-show-crew')).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('the show in the editor', () => {
  const ui = () =>
    render(
      <>
        <ProposalShowStarter page={page} />
        <BuildShowPlayer />
        <BuildShowBar />
        <BuildShowCursor boxes={boxes} />
      </>,
    );

  it('plays a shown proposal step by step, says each step and the end', () => {
    ui();
    act(() => useAssistantStore.getState().show(proposal));
    expect(useBuildShow.getState().show?.id).toBe('p1');
    expect(screen.getByRole('region', { name: 'Охлювът строи' })).toBeVisible();
    expect(screen.getByText(/стъпка 1 от 2/)).toBeVisible();
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^Стъпка 1 от 2: Добавя/));
    // The cursor is for the eyes only.
    expect(document.querySelector('.build-show-crew')).toHaveAttribute('aria-hidden', 'true');

    for (let i = 0; i < 40 && useBuildShow.getState().show; i++)
      act(() => vi.advanceTimersByTime(1000));
    expect(useBuildShow.getState().show).toBeNull();
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^Стъпка 2 от 2: Променя/));
    expect(announce).toHaveBeenLastCalledWith('Готово: охлювът показа всички 2 стъпки.');
    expect(screen.queryByRole('region', { name: 'Охлювът строи' })).toBeNull();
    // Shown again, it is not played again.
    act(() => useAssistantStore.getState().show({ ...proposal }));
    expect(useBuildShow.getState().show).toBeNull();
  });

  it('goes faster and shows all at once with the buttons or Escape', () => {
    ui();
    act(() => useAssistantStore.getState().show(proposal));
    fireEvent.click(screen.getByRole('button', { name: 'По-бързо (сега ×1)' }));
    expect(useBuildShow.getState().speed).toBe(2);
    expect(announce).toHaveBeenCalledWith('Скорост ×2.');
    fireEvent.keyDown(screen.getByRole('button', { name: 'По-бързо (сега ×2)' }), {
      key: 'Escape',
    });
    expect(useBuildShow.getState().show).toBeNull();
    expect(announce).toHaveBeenLastCalledWith('Готово: охлювът показа всички 2 стъпки.');

    act(() => useBuildShow.getState().reset());
    act(() => useAssistantStore.getState().show({ ...proposal, id: 'p2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Покажи всичко наведнъж' }));
    expect(useBuildShow.getState().show).toBeNull();
  });

  it('ends when the proposal is decided', () => {
    ui();
    act(() => useAssistantStore.getState().show(proposal));
    announce.mockClear();
    act(() => useAssistantStore.getState().decide('p1', 'accepted'));
    expect(useBuildShow.getState().show).toBeNull();
    // The chat says what happened; the show ends without words of its own.
    expect(announce).not.toHaveBeenCalled();
  });

  it('with less motion has one still frame per step', () => {
    document.documentElement.dataset.motion = 'reduced';
    ui();
    act(() => useAssistantStore.getState().show(proposal));
    expect(useBuildShow.getState().show?.frames).toHaveLength(2);
    expect(document.querySelector('.build-show-cursor')).toHaveAttribute('data-still', 'true');
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^Стъпка 1 от 2/));
  });

  it('plays a change when it is put in, in any view, and says the given words at the end', () => {
    const t = ((key: string) => key) as never;
    useEditorStore.setState({ page });
    ui();
    act(() => showApplied('p9', page, proposal.operations, 'bg', t, 'Промяната е приложена.'));
    expect(useBuildShow.getState().show?.id).toBe('apply:p9');
    // It is not cut off by the proposal being decided, only skipped on request.
    act(() => useAssistantStore.getState().decide('p9', 'accepted'));
    expect(useBuildShow.getState().show?.id).toBe('apply:p9');
    fireEvent.click(screen.getByRole('button', { name: 'Покажи всичко наведнъж' }));
    expect(announce).toHaveBeenLastCalledWith('Промяната е приложена.');
    // Watched already: not played again.
    act(() => showApplied('p9', page, proposal.operations, 'bg', t));
    expect(useBuildShow.getState().show).toBeNull();
  });

  it('goes on as the change when the proposal playing is accepted', () => {
    ui();
    act(() => useAssistantStore.getState().show(proposal));
    act(() => {
      showApplied('p1', page, proposal.operations, 'bg', ((key: string) => key) as never, 'Да.');
      useAssistantStore.getState().decide('p1', 'accepted');
    });
    expect(useBuildShow.getState().show?.id).toBe('apply:p1');
    expect(useBuildShow.getState().show?.endText).toBe('Да.');
  });

  it('ends quietly when the change shown is undone or changed again', () => {
    const after = applyOp(page, proposal.operations[0]!).page;
    useEditorStore.setState({ page });
    ui();
    act(() => showApplied('p3', page, proposal.operations, 'bg', ((key: string) => key) as never));
    act(() =>
      useEditorStore.setState((state) => ({
        page: after,
        history: {
          ...state.history,
          past: [...state.history.past, { scope: 'page', ops: [], inverses: [], label: 'x' }],
        },
      })),
    );
    expect(useBuildShow.getState().show).toBeNull();
    expect(useBuildShow.getState().ended).toBe('cancelled');
  });

  it('does not cut off a show playing for another change', () => {
    useEditorStore.setState({ page });
    ui();
    act(() => showSiteBuilt('site-2', 'bg', ((key: string) => key) as never));
    act(() => showApplied('art', page, proposal.operations, 'bg', ((key: string) => key) as never));
    expect(useBuildShow.getState().show?.id).toBe('site:site-2');
  });

  it('builds the open page again after the snail made a site', () => {
    useEditorStore.setState({ page });
    showSiteBuilt('site-1', 'bg', ((key: string) => key) as never);
    const show = useBuildShow.getState().show;
    expect(show?.id).toBe('site:site-1');
    expect(show?.base.root.children).toEqual([]);
    expect(show?.ops).toHaveLength(2);
  });
});
