import { createBlock, createPage, type Page } from '@ssb/schema';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../i18n';
import type { LandscapeDeps } from '../../art/landscape/paintLandscape';
import { demoSession } from '../../mocks/snailDemo';
import { useEditorStore } from '../editorStore';
import {
  blueprintOf,
  sketchMs,
  startOf,
  wobblyLine,
  wobblyRect,
  writtenParts,
} from '../preview/blueprint';
import { SiteBlueprint } from '../preview/SiteBlueprint';
import { useAssistantStore } from './assistantStore';
import { BuildFinale, drops } from './BuildFinale';
import { replaySite, showOver, snailSeat, snailStops, trailPath } from './BuildShow';
import {
  applyAll,
  inkedBlock,
  isInked,
  paintedLayer,
  rebuildOperations,
  showFrames,
  useBuildShow,
} from './buildShowFrames';
import { artReason, repaint, useSiteArt } from './siteArt';
import { landedProposal, openingScene, withLand, withoutLand } from './siteLand';
import { siteConceptSchema, siteProposalSchema } from './siteParts';
import { applyStyle, brushOver } from './siteStyle';
import { SiteThinking, stepStates } from './SiteThinking';
import { sketchDone, useSketchTime } from './sketchTime';

const layers = {
  backdrop: '/media/sky.webp',
  midground: '/media/houses.webp',
  foreground: '/media/bushes.webp',
};

const site = (): Page =>
  createPage({
    id: 'home',
    title: 'Начало',
    children: [
      createBlock('navigation', {
        id: 'menu',
        props: { brand: 'Слънце', links: 'Начало | #main' },
      }),
      createBlock('scene', {
        id: 'hero',
        props: { plaque: 'paper', ...layers },
        children: [createBlock('heading', { id: 'title', props: { text: 'Хлябът', level: 1 } })],
      }),
      createBlock('section', {
        id: 'about',
        children: [createBlock('text', { id: 'words', props: { text: 'От 1998 г.' } })],
      }),
    ],
  });

const deps = (): LandscapeDeps => ({
  picture: vi.fn(async () => new Blob(['x'], { type: 'image/webp' })),
  upload: vi.fn(async (_blob: Blob, name: string) => ({ url: `/media/${name}` })),
});

const fakeStill = (reduced: boolean) =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduced && query.includes('reduced-motion'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));

beforeEach(() => {
  useBuildShow.getState().reset();
  useAssistantStore.getState().reset();
  useSketchTime.getState().skip();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('building a site in front of people', () => {
  it('assembles the opening layer by layer and inks in the parts after it', () => {
    const page = site();
    const { base, ops } = rebuildOperations(page);
    expect(base.root.children).toEqual([]);
    expect(
      ops.map((op) =>
        op.type === 'insert'
          ? `+${op.block.id}`
          : op.type === 'updateProps'
            ? `${op.id}.${Object.keys(op.patch).join()}`
            : op.type,
      ),
    ).toEqual([
      '+menu',
      '+hero',
      'hero.backdrop',
      'hero.midground',
      'hero.foreground',
      '+title',
      '+about',
    ]);
    // Played to its end it is the page itself.
    expect(applyAll(base, ops)).toEqual(page);

    const frames = showFrames(base, ops, false);
    expect(isInked(ops.at(-1))).toBe(true);
    expect(isInked(ops[0])).toBe(false);
    const inked = frames.flatMap((frame) => inkedBlock(ops, frame) ?? []);
    expect(inked).toEqual(['about']);
    const painted = frames.flatMap((frame) => paintedLayer(ops, frame)?.layer ?? []);
    expect(painted).toEqual(['backdrop', 'midground', 'foreground']);
  });

  it('shows people around at the end of a site, but not after a small change or when still', () => {
    const play = (id: string, calm: boolean) => {
      const { base, ops } = rebuildOperations(site());
      useBuildShow.getState().start({ id, pageId: 'home', base, ops, sentences: [] }, calm);
      while (useBuildShow.getState().next());
      return useBuildShow.getState().finale;
    };
    expect(play('site:1', false)).toBe('site:1');
    expect(play('apply:1', false)).toBeNull();
    expect(play('site:2', true)).toBeNull();
  });

  it('tells when the show and the walk are over', async () => {
    await expect(showOver()).resolves.toBeUndefined();
    const { base, ops } = rebuildOperations(site());
    useBuildShow
      .getState()
      .start({ id: 'site:1', pageId: 'home', base, ops, sentences: [] }, false);
    let over = false;
    const done = showOver().then(() => (over = true));
    while (useBuildShow.getState().next());
    await Promise.resolve();
    expect(over).toBe(false);
    useBuildShow.getState().endFinale();
    await done;
    expect(over).toBe(true);
  });

  it('can be watched again, from the page as it is', () => {
    useEditorStore.setState({ page: site() });
    replaySite('1', 'bg', ((key: string) => key) as never);
    const first = useBuildShow.getState().show;
    expect(first?.id).toBe('site:1');
    useBuildShow.getState().next();
    replaySite('1', 'bg', ((key: string) => key) as never);
    expect(useBuildShow.getState().show?.index).toBe(0);
    useEditorStore.setState({ page: null });
  });

  it('leads the snail along a soft trail, beside the words it works on', () => {
    expect(trailPath({ x: 0, y: 0 }, { x: 100, y: 0 })).toBe('M0.0 0.0Q50.0 22.0 100.0 0.0');
    expect(trailPath({ x: 5, y: 5 }, { x: 5, y: 5 })).not.toContain('NaN');
    const { base, ops } = rebuildOperations(site());
    const frames = showFrames(base, ops, false);
    const boxes = [
      { id: 'hero', x: 0, y: 100, width: 1200, height: 600 },
      { id: 'about', x: 0, y: 700, width: 1200, height: 300 },
    ];
    const stops = snailStops(frames, frames.length - 1, boxes);
    expect(stops).toHaveLength(4);
    expect(stops[0]).toEqual({ x: 160, y: 780 });
    expect(snailSeat({ x: 10, y: 10 }, undefined)).toEqual({ x: 190, y: 120 });
    expect(snailSeat({ x: 0, y: 0 }, boxes[0])).toEqual({ x: 1032, y: 290 });
    expect(snailSeat({ x: 0, y: 0 }, { x: 300, y: 200, width: 200, height: 60 })).toEqual({
      x: 650,
      y: 230,
    });
  });
});

describe('the end of the building', () => {
  it('splashes its drops evenly around the snail', () => {
    const all = drops(26);
    expect(all).toHaveLength(26);
    expect(new Set(all.map((drop) => `${drop.x},${drop.y}`)).size).toBe(26);
    expect(drops(26)).toEqual(all);
  });

  it('can be ended with its button and with Escape, and says so', async () => {
    fakeStill(false);
    const user = userEvent.setup();
    render(<BuildFinale />);
    expect(screen.queryByRole('button')).toBeNull();
    act(() => useBuildShow.setState({ finale: 'site:1' }));
    await user.click(screen.getByRole('button', { name: 'Спри разходката' }));
    expect(useBuildShow.getState().finale).toBeNull();
    act(() => useBuildShow.setState({ finale: 'site:1' }));
    screen.getByRole('button', { name: 'Спри разходката' }).focus();
    await user.keyboard('{Escape}');
    expect(useBuildShow.getState().finale).toBeNull();
  });

  it('is skipped with less motion', () => {
    fakeStill(true);
    render(<BuildFinale />);
    act(() => useBuildShow.setState({ finale: 'site:1' }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(useBuildShow.getState().finale).toBeNull();
  });
});

describe('the sketch of the plan', () => {
  const { concept } = demoSession();

  it('has a box for every part, one under another, the same every time', () => {
    const plan = blueprintOf(concept);
    expect(plan.parts.map((part) => part.pattern)).toEqual(
      concept.pages[0]!.sections.map((section) => section.pattern),
    );
    plan.parts.forEach((part, index) => {
      const next = plan.parts[index + 1];
      if (next) expect(next.y).toBeGreaterThan(part.y + part.height);
      for (const line of part.lines) expect(line).not.toMatch(/NaN|undefined/);
    });
    expect(plan.height).toBeGreaterThan(plan.parts.at(-1)!.y + plan.parts.at(-1)!.height);
    expect(blueprintOf(concept)).toEqual(plan);
  });

  it('draws lines as a hand does, and knows how long it takes', () => {
    expect(wobblyLine(0, 0, 100, 0, () => 0.5)).toBe('M0.0 0.0Q50.0 0.0 100.0 0.0');
    expect(wobblyRect(0, 0, 10, 10, () => 0.5)).toMatch(/^M0\.0 0\.0Q/);
    expect(startOf(1)).toBeGreaterThan(startOf(0));
    expect(sketchMs(6)).toBeGreaterThan(startOf(6));
  });

  it('hatches the parts whose words are written', () => {
    expect(writtenParts(6, 'concept', 9)).toBe(0);
    expect(writtenParts(6, 'words', 0)).toBe(0);
    expect(writtenParts(6, 'words', 8)).toBe(2);
    expect(writtenParts(6, 'words', 999)).toBe(5);
    expect(writtenParts(6, 'taste', 0)).toBe(6);
  });

  it('is shown while the snail thinks, hidden from screen readers, and can be skipped', async () => {
    fakeStill(false);
    const user = userEvent.setup();
    const { container } = render(<SiteBlueprint />);
    expect(container).toBeEmptyDOMElement();
    act(() => useAssistantStore.setState({ siteConcept: concept, buildsAtOnce: true }));
    const sheet = container.querySelector('.site-blueprint')!;
    expect(sheet).toHaveAttribute('aria-hidden', 'true');
    expect(sheet.querySelectorAll('image')).toHaveLength(3);
    expect(sheet).toHaveTextContent(concept.world.name);
    expect(useSketchTime.getState().until).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Покажи сайта веднага' }));
    expect(useSketchTime.getState().until).toBeNull();
  });

  it('is simply there with less motion, and nothing waits for it', () => {
    fakeStill(true);
    act(() => useAssistantStore.setState({ siteConcept: concept }));
    const { container } = render(<SiteBlueprint />);
    expect(container.querySelector('.site-blueprint')).toHaveAttribute('data-still', 'true');
    expect(useSketchTime.getState().until).toBeNull();
  });

  it('keeps a site waiting only while the pencil moves', async () => {
    await expect(sketchDone()).resolves.toBeUndefined();
    vi.useFakeTimers();
    useSketchTime.getState().begin(1000);
    let done = false;
    const waiting = sketchDone().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(500);
    expect(done).toBe(false);
    useSketchTime.getState().skip();
    await waiting;
    expect(done).toBe(true);
  });
});

describe('how the snail thinks, in the chat', () => {
  it('knows what is done, what is now and what comes', () => {
    expect(stepStates('words').map(({ state }) => state)).toEqual([
      'done',
      'done',
      'now',
      'next',
      'next',
    ]);
  });

  it('shows the world, its colours and its letters as soon as there are any', () => {
    act(() => useAssistantStore.setState({ siteProgress: { phase: 'concept' } }));
    const { container } = render(<SiteThinking />);
    const card = container.querySelector('.site-thinking')!;
    expect(card).toHaveAttribute('aria-hidden', 'true');
    expect(card).not.toHaveTextContent('Утро на калдъръма');
    act(() => useAssistantStore.setState({ siteConcept: demoSession().concept }));
    expect(card).toHaveTextContent('Утро на калдъръма');
    expect(card.querySelectorAll('.site-thinking__colours > span')).toHaveLength(5);
  });
});

describe('the land of a site', () => {
  it('is put behind the opening before the site is built', async () => {
    const { proposal } = demoSession();
    const landed = await landedProposal('p', proposal, deps());
    expect(openingScene(landed)?.props).toMatchObject({
      backdrop: '/media/landscape-backdrop.webp',
      midground: '/media/landscape-midground.webp',
      foreground: '/media/landscape-foreground.webp',
    });
    expect(openingScene(proposal)?.props.backdrop).toBeUndefined();
  });

  it('is left out when it cannot be painted, or the site has no scene', async () => {
    const { proposal } = demoSession();
    const broken = { ...deps(), picture: vi.fn(async () => Promise.reject(new Error('no'))) };
    expect(await landedProposal('p', proposal, broken)).toBe(proposal);
    const plain = { ...proposal, landscape: undefined };
    expect(await landedProposal('p', plain, deps())).toBe(plain);
    const noScene = { ...proposal, pages: [{ title: 'Начало', blocks: [createBlock('text')] }] };
    expect(withLand(noScene, layers)).toBe(noScene);
  });

  it('makes room for a painted scene in the same step', () => {
    const operation = {
      type: 'updateProps',
      id: 'hero',
      patch: { backdrop: '/media/painted.webp' },
    } as const;
    expect(withoutLand(site(), operation)).toEqual({
      ...operation,
      patch: { backdrop: '/media/painted.webp', midground: '', foreground: '' },
    });
    const other = { type: 'updateProps', id: 'about', patch: { image: '/x' } } as const;
    expect(withoutLand(site(), other)).toBe(other);
  });
});

describe('another style of a site', () => {
  it('changes the theme at once and paints the land again in its colours', async () => {
    const { proposal } = demoSession();
    const scene = openingScene(proposal)!;
    const apply = vi.fn();
    const applySite = vi.fn();
    const page = createPage({
      id: 'home',
      title: 'Начало',
      children: [{ ...scene, props: { ...scene.props, ...layers } }],
    });
    useEditorStore.setState({ page, apply, applySite });
    const style = proposal.styles![0]!;
    await applyStyle('p', proposal, style.tokens, 'Друг стил', deps());
    expect(applySite).toHaveBeenCalledWith(
      [{ type: 'updateTokens', patch: style.tokens }],
      'Друг стил',
    );
    expect(apply.mock.calls[0]![0]).toEqual([
      {
        type: 'updateProps',
        id: scene.id,
        patch: {
          backdrop: '/media/landscape-backdrop.webp',
          midground: '/media/landscape-midground.webp',
          foreground: '/media/landscape-foreground.webp',
        },
      },
    ]);
    // A painted scene stays as it is.
    apply.mockClear();
    useEditorStore.setState({
      page: createPage({ id: 'home', title: 'Начало', children: [scene] }),
    });
    await applyStyle('p', proposal, style.tokens, 'Друг стил', deps());
    expect(apply).not.toHaveBeenCalled();
    useEditorStore.setState(useEditorStore.getInitialState());
  });

  it('is brushed over where the browser can, and not with less motion', async () => {
    const change = vi.fn();
    const root = { dataset: {} as Record<string, string> };
    const start = vi.fn((work: () => void) => {
      work();
      return { finished: Promise.resolve() };
    });
    const page = { documentElement: root, startViewTransition: start } as unknown as Document;
    fakeStill(false);
    brushOver(change, page);
    expect(start).toHaveBeenCalledOnce();
    await waitFor(() => expect(root.dataset.restyle).toBeUndefined());
    fakeStill(true);
    brushOver(change, page);
    expect(start).toHaveBeenCalledOnce();
    expect(change).toHaveBeenCalledTimes(2);
  });
});

describe('the pictures of a site', () => {
  it('name why one failed', () => {
    expect(artReason(new Error('assistant_busy'))).toBe('busy');
    expect(artReason(new Error('drawing_quality_rejected'))).toBe('quality');
    expect(artReason('?')).toBe('other');
  });

  it('can be painted again one by one, but not while they are painted', async () => {
    const { proposal } = demoSession();
    const slot = proposal.art[0]!;
    const paint = vi.fn(async () => Promise.reject(new Error('drawing_quality_rejected')));
    const paintDeps = {
      paint,
      upload: vi.fn(),
      getPage: vi.fn(),
      saveOperations: vi.fn(),
      animate: () => false,
    };
    useSiteArt.setState({
      pictures: [{ slot, state: 'waiting' }],
      place: { projectId: 'p', pageIds: ['home'] },
      controller: null,
    });
    expect(await repaint(0, paintDeps)).toBe(false);
    expect(paint).not.toHaveBeenCalled();
    useSiteArt.setState({ pictures: [{ slot, state: 'failed', reason: 'busy' }] });
    expect(await repaint(0, paintDeps)).toBe(false);
    expect(paint).toHaveBeenCalledOnce();
    expect(useSiteArt.getState().pictures[0]).toMatchObject({ state: 'failed', reason: 'quality' });
    expect(await repaint(7, paintDeps)).toBe(false);
    useSiteArt.setState({ pictures: [], place: null });
  });
});

describe('what the snail sends', () => {
  it('is checked: the kept conversation fits, a made-up land does not', () => {
    const { concept, proposal } = demoSession();
    expect(siteConceptSchema.safeParse(concept).success).toBe(true);
    expect(siteProposalSchema.safeParse(proposal).success).toBe(true);
    const wrong = { ...concept, landscape: { ...concept.landscape, kind: 'moon' } };
    expect(siteConceptSchema.safeParse(wrong).success).toBe(false);
  });
});
