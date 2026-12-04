import { createBlock, createPage, defaultTokens } from '@ssb/schema';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { asksForSite, mockSite } from '../../mocks/assistant';
import { artFrame } from '../preview/SiteSketchOverlay';
import { useAssistantStore } from './assistantStore';
import { SiteQuestionsCard } from './SiteCards';
import { paintOne, type PaintDeps, paintSite, useSiteArt } from './siteArt';
import {
  answersAsText,
  questionsAsText,
  type SiteArt,
  siteArtSchema,
  type SiteProposal,
  siteProposalSchema,
  strokePoints,
} from './siteParts';
import { applySiteProposal, restoreSite, type SiteApi, withMenus } from './siteProposal';

const questions = [
  { id: 'kade', text: 'Къде ще е панаирът?', options: ['В Капана', 'На площада'] },
  { id: 'koga', text: 'Кога?', options: ['Петък', 'Събота'] },
];

const proposal: SiteProposal = siteProposalSchema.parse({
  id: 'site-1',
  world: { name: 'Нощният панаир', idea: 'Две вечери под гирляндите.' },
  direction: { id: 'night-fair', name: 'Нощен панаир' },
  kit: { id: 'cartoon', name: 'Анимационен' },
  tokens: { colors: { primary: '#c2352b' }, fonts: { heading: 'montserrat', body: 'noto-sans' } },
  pages: [
    {
      title: 'Начало',
      blocks: [
        createBlock('navigation', { id: 'menu', props: { links: 'Програма | #programa' } }),
        createBlock('section', { id: 'scene', props: { label: 'Начало' } }),
      ],
    },
    { title: 'Програма', blocks: [createBlock('section', { id: 'programa', props: {} })] },
  ],
  art: [
    {
      slot: 'scene',
      page: 0,
      blockId: 'scene',
      prop: 'image',
      kind: 'scene',
      subject: 'A night fair',
      kit: 'cartoon',
      palette: 'navy and gold',
      space: 'center',
    },
  ],
});

describe('the parts of a site in the chat', () => {
  it('turns questions into words for the model, and answers into one message', () => {
    expect(questionsAsText(questions)).toBe(
      '1. Къде ще е панаирът? (В Капана / На площада)\n2. Кога? (Петък / Събота)',
    );
    expect(answersAsText(questions, { kade: 'В Капана' }, 'Реши ти')).toBe(
      'Къде ще е панаирът? — В Капана\nКога? — Реши ти',
    );
  });

  it('reads the points of a sketch line and refuses a picture that is not one', () => {
    expect(strokePoints('10,20 30.5,40')).toEqual([
      { x: 10, y: 20 },
      { x: 30.5, y: 40 },
    ]);
    expect(
      siteArtSchema.safeParse({
        slot: 'scene',
        image: { dataUrl: 'javascript:alert(1)', width: 100, height: 100 },
        strokes: [],
        model: 'x',
      }).success,
    ).toBe(false);
  });
});

describe('making a site from a proposal', () => {
  function fakeApi() {
    const pages = new Map([
      ['home', { page: createPage({ id: 'home', title: 'Начало' }), version: 3 }],
    ]);
    const summaries = () =>
      [...pages.values()].map(({ page }) => ({
        id: page.id,
        title: page.title,
        slug: page.id === 'home' ? '' : page.slug,
      }));
    const calls: string[] = [];
    const api = {
      getSite: vi.fn(async () => ({
        settings: { name: 'X', language: 'bg' },
        tokens: defaultTokens,
        pages: summaries(),
        version: 7,
      })),
      getPage: vi.fn(async (_project: string, id: string) => structuredClone(pages.get(id)!)),
      createPage: vi.fn(async (_project: string, title: string) => {
        const page = createPage({ id: `page-${pages.size}`, title, slug: 'programa' });
        pages.set(page.id, { page, version: 0 });
        calls.push(`create ${title}`);
        return { page, version: 0 };
      }),
      deletePage: vi.fn(async (_project: string, id: string) => {
        pages.delete(id);
        calls.push(`delete ${id}`);
      }),
      saveOperations: vi.fn(
        async (_project: string, id: string, version: number, ops: unknown[]) => {
          calls.push(`save ${id} v${version} (${ops.length})`);
          return { version: version + 1 };
        },
      ),
      saveSiteOperations: vi.fn(async (_project: string, version: number) => {
        calls.push(`theme v${version}`);
        return { version: version + 1 };
      }),
    };
    return { api: api as unknown as SiteApi, calls, raw: api };
  }

  it('sets the theme, makes the new pages and fills every page, saying how far it is', async () => {
    const { api, calls } = fakeApi();
    const steps: string[] = [];
    const applied = await applySiteProposal('p', proposal, api, (step, total) =>
      steps.push(`${step}/${total}`),
    );
    expect(calls).toEqual([
      'theme v7',
      'create Програма',
      'save home v3 (2)',
      'save page-1 v0 (1)',
    ]);
    expect(steps).toEqual(['1/4', '2/4', '3/4', '4/4']);
    expect(applied).toMatchObject({
      homeId: 'home',
      pageIds: ['home', 'page-1'],
      createdPageIds: ['page-1'],
    });
  });

  it('joins the pages in every menu, keeping the places of the page', () => {
    const [menu] = withMenus(proposal.pages[0]!.blocks, [
      { id: 'home', slug: '', title: 'Начало' },
      { id: 'page-1', slug: 'programa', title: 'Програма' },
    ]);
    expect(menu!.props.links).toBe('Начало | /\nПрограма | /programa/');
  });

  it('puts the old site back: its theme, its home page and no new pages', async () => {
    const { api, calls } = fakeApi();
    const applied = await applySiteProposal('p', proposal, api);
    calls.length = 0;
    await restoreSite('p', applied, api);
    expect(calls[0]).toMatch(/^theme v/);
    expect(calls).toContain('delete page-1');
    expect(calls.at(-1)).toMatch(/^save home/);
  });
});

describe('painting the pictures of a site', () => {
  const art: SiteArt = {
    slot: 'scene',
    image: { dataUrl: 'data:image/webp;base64,AAAA', width: 1920, height: 1097 },
    strokes: [{ points: '10,10 20,20', brush: 'pencil', color: '#3b342f', width: 0.6 }],
    model: 'Flux',
  };

  it('starts a picture as a job and asks about it until it comes, waiting out a lost moment', async () => {
    const asked: string[] = [];
    const answers = [
      () => Response.json({ state: 'waiting', progress: { phase: 'queued', position: 3 } }),
      () => {
        throw new TypeError('Failed to fetch');
      },
      () => Response.json({ state: 'waiting', progress: { phase: 'painting', seconds: 40 } }),
      () => Response.json({ state: 'done', art }),
    ];
    const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      asked.push(`${init?.method ?? 'GET'} ${String(url).split('/assistant/')[1]}`);
      if (init?.method === 'POST') return Response.json({ id: 'job-1' }, { status: 202 });
      return answers.shift()!();
    });
    const waits: string[] = [];
    const painted = await paintOne(
      'p',
      proposal.art[0]!,
      new AbortController().signal,
      (waiting) => waits.push(`${waiting.phase} ${waiting.position ?? waiting.seconds}`),
      send as unknown as typeof fetch,
      1,
    );
    expect(painted).toEqual(art);
    expect(waits).toEqual(['queued 3', 'painting 40']);
    expect(asked).toEqual([
      'POST art',
      'GET art/job-1',
      'GET art/job-1',
      'GET art/job-1',
      'GET art/job-1',
    ]);
  });

  it('stops the job when the painting is stopped, and says why a job failed', async () => {
    const methods: string[] = [];
    const controller = new AbortController();
    const send = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      methods.push(init?.method ?? 'GET');
      if (init?.method === 'POST') return Response.json({ id: 'job-2' }, { status: 202 });
      controller.abort();
      return Response.json({ state: 'waiting', progress: { phase: 'queued' } });
    });
    await expect(
      paintOne(
        'p',
        proposal.art[0]!,
        controller.signal,
        () => {},
        send as unknown as typeof fetch,
        1,
      ),
    ).rejects.toThrow();
    expect(methods).toContain('DELETE');

    const failing = vi.fn(async (_url: string | URL | Request, init?: RequestInit) =>
      init?.method === 'POST'
        ? Response.json({ id: 'job-3' }, { status: 202 })
        : Response.json({ state: 'failed', code: 'drawing_quality_rejected' }),
    );
    await expect(
      paintOne(
        'p',
        proposal.art[0]!,
        new AbortController().signal,
        () => {},
        failing as unknown as typeof fetch,
        1,
      ),
    ).rejects.toThrow('drawing_quality_rejected');
  });

  it('puts each picture into its block on its page, and counts the ones that fail', async () => {
    const saved: unknown[] = [];
    const home = createPage({
      id: 'home',
      title: 'Начало',
      children: [
        createBlock('section', { id: 'scene', props: {} }),
        createBlock('sticker', { id: 'owl', props: { src: '/media/owl.webp' } }),
      ],
    });
    const deps: PaintDeps = {
      paint: vi.fn().mockResolvedValueOnce(art),
      upload: vi.fn(async () => ({ url: '/media/scene.webp' })),
      getPage: vi.fn(async () => ({ page: structuredClone(home), version: 4 })),
      saveOperations: vi.fn(async (...args: Parameters<PaintDeps['saveOperations']>) => {
        saved.push(args);
        return 5;
      }),
      animate: () => false,
    };
    globalThis.fetch = vi.fn(async () => new Response(new Blob(['x']))) as typeof fetch;
    const result = await paintSite(
      'p',
      [
        // The same picture goes to a second place; a third place that is not there is skipped.
        {
          ...proposal.art[0]!,
          more: [
            { blockId: 'owl', prop: 'src' },
            { blockId: 'gone', prop: 'src' },
          ],
        },
        { ...proposal.art[0]!, slot: 'prop1', prop: 'src', kind: 'cutout' },
      ],
      ['home', 'page-1'],
      deps,
    );
    expect(result).toEqual({ painted: 1, failed: 1 });
    expect(saved[0]).toEqual([
      'p',
      'home',
      4,
      [
        { type: 'updateProps', id: 'scene', patch: { image: '/media/scene.webp' } },
        { type: 'updateProps', id: 'owl', patch: { src: '/media/scene.webp' } },
      ],
    ]);
    expect(useSiteArt.getState()).toMatchObject({
      waiting: null,
      showing: null,
      painted: 1,
      failed: 1,
    });
  });

  it('fails a picture whose block is gone, and sends the site it is painted for', async () => {
    const deps: PaintDeps = {
      paint: vi.fn().mockResolvedValue(art),
      upload: vi.fn(async () => ({ url: '/media/scene.webp' })),
      getPage: vi.fn(async () => ({
        page: createPage({ id: 'home', title: 'Начало' }),
        version: 1,
      })),
      saveOperations: vi.fn(async () => 2),
      animate: () => false,
    };
    globalThis.fetch = vi.fn(async () => new Response(new Blob(['x']))) as typeof fetch;
    expect(await paintSite('p', proposal.art, ['home'], deps)).toEqual({ painted: 0, failed: 1 });
    expect(deps.saveOperations).not.toHaveBeenCalled();

    const bodies: string[] = [];
    const send = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      bodies.push(String(init?.body));
      return Response.json({ code: 'drawing_unavailable' }, { status: 503 });
    });
    const adapt = { name: 'Колелото', about: 'Поправяме велосипеди.' };
    await expect(
      paintOne('p', { ...proposal.art[0]!, adapt }, new AbortController().signal, () => {}, send),
    ).rejects.toThrow('drawing_unavailable');
    expect(JSON.parse(bodies[0]!)).toMatchObject({
      slot: 'scene',
      subject: 'A night fair',
      adapt,
    });
  });

  it('draws a scene over its whole block, and a cut-out in a square where it stands', () => {
    const box = { id: 'b', x: 10, y: 20, width: 1000, height: 600 };
    expect(artFrame({ slot: proposal.art[0]!, art, name: 'x' }, box, {})).toEqual({
      left: 10,
      top: 20,
      width: 1000,
      height: 600,
      fit: 'slice',
    });
    const sticker = { ...proposal.art[0]!, prop: 'src' as const, kind: 'cutout' as const };
    expect(
      artFrame({ slot: sticker, art, name: 'x' }, box, { size: 's', align: 'right' }),
    ).toMatchObject({
      left: 10 + 1000 - 112,
      width: 112,
      fit: 'meet',
    });
  });
});

describe('the questions card', () => {
  it('sends the chosen answers, or lets the snail decide, as one message', async () => {
    const onAnswer = vi.fn();
    render(<SiteQuestionsCard questions={questions} active onAnswer={onAnswer} />);
    expect(screen.queryByRole('textbox', { name: 'Ваш отговор на „Кога?“' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Въпрос 2 от 2' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'В Капана' }));
    expect(onAnswer).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Въпрос 1 от 2' }));
    expect(screen.getByRole('button', { name: 'В Капана' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Въпрос 2 от 2' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Ваш отговор на „Кога?“' }),
      '7 ноември',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Изпрати отговорите' }));
    expect(onAnswer).toHaveBeenCalledWith('Къде ще е панаирът? — В Капана\nКога? — 7 ноември');
    expect(screen.queryByRole('button', { name: 'Изпрати отговорите' })).toBeNull();
  });

  it('uses the spoken choice number for the current question', () => {
    const onAnswer = vi.fn();
    render(<SiteQuestionsCard questions={questions} active onAnswer={onAnswer} />);
    act(() => useAssistantStore.getState().answerQuestionByVoice?.('Вариант две.'));
    expect(onAnswer).not.toHaveBeenCalled();
    act(() => useAssistantStore.getState().answerQuestionByVoice?.('1'));
    expect(onAnswer).toHaveBeenCalledWith('Къде ще е панаирът? — На площада\nКога? — Петък');
    expect(useAssistantStore.getState().answerQuestionByVoice).toBeNull();
  });
});

describe('the mock site for tests', () => {
  it('knows a request for a site, asks first and then proposes a valid site', () => {
    expect(asksForSite('Направи ми сайт за пекарна')).toBe(true);
    expect(asksForSite('Нарисувай котка')).toBe(false);
    expect(mockSite('Сайт за панаир', false, 'bg')).toHaveProperty('questions');
    const made = mockSite('Как се казва? — Нощният панаир', true, 'bg');
    expect('proposal' in made && siteProposalSchema.safeParse(made.proposal).success).toBe(true);
  });
});
