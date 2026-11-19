import { findBlock } from '@ssb/schema';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { useAssistantStore } from '../editor/assistant/assistantStore';
import { useSiteArt } from '../editor/assistant/siteArt';
import { presets } from '../editor/theme/themes';
import { loginAsDemo, renderApp } from '../test/renderApp';
import { mockDb, server } from '../test/server';
import { defaultAnswers, templates, templateTokens } from './buildSite';
import { createSite, siteApi } from './createSite';
import { stepProblems } from './WizardPage';

const question = (name: string) => screen.findByRole('heading', { level: 2, name });

async function next(user: ReturnType<typeof renderApp>['user']) {
  await user.click(screen.getByRole('button', { name: 'Напред' }));
}

describe('stepProblems', () => {
  it('asks for a name, a photo description with a photo, and a real email for the form', () => {
    const answers = defaultAnswers('blog');
    expect(stepProblems('name', answers)).toEqual({ name: 'wizard.errors.name' });
    expect(stepProblems('name', { ...answers, name: 'Мария' })).toEqual({});
    expect(stepProblems('photo', { ...answers, photo: { src: '/a.jpg', alt: '' } })).toEqual({
      photoAlt: 'wizard.errors.photoAlt',
    });
    expect(stepProblems('photo', { ...answers, photo: { src: '', alt: '' } })).toEqual({});
    expect(stepProblems('contact', { ...answers, email: 'не' })).toEqual({
      email: 'wizard.errors.email',
    });
    expect(stepProblems('contact', { ...answers, contact: false })).toEqual({});
  });
});

describe('createSite', () => {
  it('creates the project with its pictures, fills its home page, sets the theme and the form address', async () => {
    const calls: string[] = [];
    const fake: typeof siteApi = {
      createProject: vi.fn(async (name: string) => {
        calls.push(`create ${name}`);
        return { id: 'new', name, homePageId: 'home' } as Awaited<
          ReturnType<typeof siteApi.createProject>
        >;
      }),
      getSite: vi.fn(
        async () =>
          ({ version: 3, pages: [] }) as unknown as Awaited<ReturnType<typeof siteApi.getSite>>,
      ),
      getPage: vi.fn(
        async () =>
          ({
            page: {
              id: 'home',
              root: { id: 'root', type: 'page', props: {}, style: {}, children: [] },
            },
            version: 7,
          }) as unknown as Awaited<ReturnType<typeof siteApi.getPage>>,
      ),
      saveOperations: vi.fn(async (_p, _page, version, operations) => {
        calls.push(`page v${version}: ${operations.length} ops`);
        return version + 1;
      }),
      saveSiteOperations: vi.fn(async (_p, version) => {
        calls.push(`site v${version}`);
        return version + 1;
      }),
      saveFormSettings: vi.fn(async (_p, settings) => {
        calls.push(`form ${settings.recipient}`);
        return settings;
      }),
      templateArtFile: vi.fn(async (id: string) => {
        // One picture does not load: the site is made without it.
        if (id === 'event-tickets') throw new Error('offline');
        return new Blob([id], { type: 'image/webp' });
      }),
      uploadMedia: vi.fn(async (_p, _file, name = '') => {
        calls.push(`media ${name}`);
        return { url: `/media/${name}` } as Awaited<ReturnType<typeof siteApi.uploadMedia>>;
      }),
    };
    const answers = { ...defaultAnswers('event'), name: ' Фестивал ', email: 'fest@primer.bg' };

    expect(await createSite(answers, 'текст', fake)).toBe('new');
    expect(calls.slice(0, 3)).toEqual([
      'create Фестивал',
      'media event-scene.webp',
      'media event-owl.webp',
    ]);
    expect(calls[3]).toMatch(/^page v7: \d+ ops$/);
    expect(calls.slice(4)).toEqual(['site v3', 'form fest@primer.bg']);

    const operations = JSON.stringify(vi.mocked(fake.saveOperations).mock.calls[0]![3]);
    expect(operations).toContain('"backdrop":"/media/event-scene.webp"');
    expect(operations).toContain('"src":"/media/event-owl.webp"');
    expect(operations).not.toContain('{{art:');
    expect(operations).not.toContain('programme-tickets');
    expect(vi.mocked(fake.saveSiteOperations).mock.calls[0]![2]).toEqual([
      { type: 'updateTokens', patch: templateTokens('event') },
    ]);
  });
});

describe('wizard', () => {
  it('makes a blank site with one press, without a template or a question, in the editor', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/new');
    await question('За какво е сайтът?');

    // Above the questions; the purposes below are only those with a template.
    expect(screen.queryByRole('radio', { name: /^Празен сайт/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Празен сайт/ }));

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/p\/[^/]+\/edit$/));
    const projectId = router.state.location.pathname.split('/')[2]!;
    const owner = mockDb.findUserByEmail('demo@primer.bg')!;
    expect(mockDb.findProject(owner.id, projectId)?.name).toBe('Моят сайт');
    const site = mockDb.getSite(owner.id, projectId)!;
    expect(site.tokens).toEqual(presets.classic);
    const home = mockDb.getPage(owner.id, projectId, site.pages[0]!.id)!.page;
    expect(home.root.children).toEqual([]);
    expect(mockDb.getFormSettings(owner.id, projectId)?.recipient ?? null).toBeNull();
  }, 60_000);

  it('hands a site told in words to the snail, whose chat opens in the editor', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/new');
    await question('За какво е сайтът?');

    await user.click(screen.getByRole('button', { name: /^Разкажи на охлюва/ }));

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/p\/[^/]+\/edit$/));
    const projectId = router.state.location.pathname.split('/')[2]!;
    const owner = mockDb.findUserByEmail('demo@primer.bg')!;
    expect(mockDb.findProject(owner.id, projectId)?.name).toBe('Сайтът от охлюва');
    expect(router.state.location.search).toContain('mode=blocks');
    await waitFor(() => expect(useAssistantStore.getState().siteMode).toBe(true));
    expect(useAssistantStore.getState().open).toBe(true);
  }, 60_000);

  it('builds a site from a few answers, one question at a time', async () => {
    loginAsDemo();
    const { user, router } = renderApp('/new');
    expect(await question('За какво е сайтът?')).toBeInTheDocument();
    expect(screen.getByText('Стъпка 1 от 6')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Малък бизнес/ }));
    await next(user);

    expect(await question('Как се казва?')).toHaveFocus();
    await next(user);
    const name = screen.getByRole('textbox', { name: 'Име на сайта' });
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription(/Напишете име на сайта\./);
    await user.type(name, 'Пекарна „Слънце“');
    await next(user);

    await question('Разкажете с няколко изречения');
    await user.type(
      screen.getByRole('textbox', { name: 'Няколко изречения' }),
      'Печем хляб всяка сутрин.',
    );
    await next(user);
    await question('Искате ли снимка най-горе?');
    await next(user);
    // No question about colours: they come with the template.
    expect(await question('Какво да има в сайта?')).toHaveFocus();
    await user.click(screen.getByRole('checkbox', { name: 'Работно време и адрес' }));
    await next(user);

    await question('Да има ли форма за контакт?');
    await user.type(
      screen.getByRole('textbox', { name: 'Имейл, на който да идват съобщенията' }),
      'hlyab',
    );
    await next(user);
    expect(
      screen.getByRole('textbox', { name: 'Имейл, на който да идват съобщенията' }),
    ).toHaveFocus();
    await user.type(
      screen.getByRole('textbox', { name: 'Имейл, на който да идват съобщенията' }),
      '@primer.bg',
    );
    await next(user);

    await question('Всичко наред ли е?');
    expect(screen.getByText('Последна проверка')).toBeInTheDocument();
    const review = screen.getByRole('form', { name: 'Всичко наред ли е?' });
    expect(review).toHaveTextContent('Пекарна „Слънце“');
    expect(review).toHaveTextContent('Услуги, За нас, Чести въпроси');
    expect(review).toHaveTextContent('Да, съобщенията идват на hlyab@primer.bg');

    // Going back keeps every answer.
    await user.click(within(review).getByRole('button', { name: 'Промени: Име' }));
    expect(await question('Как се казва?')).toHaveFocus();
    expect(screen.getByRole('textbox', { name: 'Име на сайта' })).toHaveValue('Пекарна „Слънце“');
    for (let i = 0; i < 5; i += 1) await next(user);
    await question('Всичко наред ли е?');

    await user.click(screen.getByRole('button', { name: 'Създай сайта' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Сайтът ви е готов' }),
    ).toBeInTheDocument();
    const projectId = router.state.location.pathname.split('/')[2]!;
    expect(router.state.location.pathname).toBe(`/p/${projectId}/ready`);

    const user0 = mockDb.findUserByEmail('demo@primer.bg')!;
    const site = mockDb.getSite(user0.id, projectId)!;
    expect(site.tokens).toEqual(templateTokens('business'));
    expect(review).not.toHaveTextContent('Цветове');
    const home = mockDb.getPage(user0.id, projectId, site.pages[0]!.id)!.page;
    expect(home.root.children.map((block) => block.id)).toEqual([
      'menu',
      'hero',
      'services',
      'band',
      'about',
      'faq',
      'contact',
      'footer',
    ]);
    expect(findBlock(home, 'hero-title')?.block.props.text).toBe('Пекарна „Слънце“');
    // The pictures of the template are the project's own, in its media.
    const hero = findBlock(home, 'hero')?.block;
    expect(hero?.props.backdrop).toMatch(/^(\/media\/|data:image\/webp)/);
    expect(hero?.props.character).toMatch(/^(\/media\/|data:image\/webp)/);

    expect(mockDb.getFormSettings(user0.id, projectId)).toEqual({ recipient: 'hlyab@primer.bg' });

    await user.click(screen.getByRole('button', { name: 'Публикувай' }));
    // The live region says the same words for a moment; the page's own line is in main.
    expect(
      await within(screen.getByRole('main')).findByText(/Сайтът е публикуван на адрес/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Преглед' })).toHaveAttribute(
      'href',
      `/p/${projectId}/preview`,
    );
    expect(screen.getByRole('link', { name: 'Редактирай' })).toHaveAttribute(
      'href',
      `/p/${projectId}/edit`,
    );
  }, 60_000);

  it('lets the snail paint the pictures for the site only, in the editor, when it can paint', async () => {
    server.use(
      http.get('*/__assistant/status', () =>
        HttpResponse.json({
          state: 'ready',
          provider: 'groq',
          model: 'openai/gpt-oss-120b',
          image: 'configured',
        }),
      ),
    );
    loginAsDemo();
    const { user, router } = renderApp('/new');
    await question('За какво е сайтът?');
    await user.click(screen.getByRole('radio', { name: /^Събитие/ }));
    await next(user);
    await question('Как се казва?');
    await user.type(screen.getByRole('textbox', { name: 'Име на сайта' }), 'Колелото');
    await next(user);
    await question('Разкажете с няколко изречения');
    await user.type(
      screen.getByRole('textbox', { name: 'Няколко изречения' }),
      'Велосипеден панаир в Пловдив.',
    );
    for (const step of ['Искате ли снимка най-горе?', 'Какво да има в сайта?']) {
      await next(user);
      await question(step);
    }
    await next(user);
    await question('Да има ли форма за контакт?');
    await user.click(screen.getByRole('radio', { name: /^Не, без форма/ }));
    await next(user);
    await question('Всичко наред ли е?');
    const paint = screen.getByRole('checkbox', {
      name: /Охлювът да нарисува картините само за вашия сайт/,
    });
    expect(paint).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Създай сайта' }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/p\/[^/]+\/edit$/));
    expect(router.state.location.search).toContain('mode=blocks');
    const card = await screen.findByRole('region', { name: 'Картините само за вашия сайт' });
    // Without AI Horde in the tests no picture comes: the template's pictures stay.
    expect(
      await within(card).findByText(
        'Този път не успях да нарисувам картините. Остават тези от темплейта.',
      ),
    ).toBeInTheDocument();
    useSiteArt.setState({ source: null });
  }, 60_000);

  it('keeps the answers when the page is opened again in the same tab', async () => {
    loginAsDemo();
    const first = renderApp('/new');
    await question('За какво е сайтът?');
    await first.user.click(screen.getByRole('radio', { name: /^Събитие/ }));
    await waitFor(() =>
      expect(window.sessionStorage.getItem('ssb.wizard.answers')).toMatch(/"event"/),
    );
    cleanup();

    renderApp('/new');
    await question('За какво е сайтът?');
    expect(screen.getByRole('radio', { name: /^Събитие/ })).toBeChecked();
    window.sessionStorage.clear();
  });

  it('takes the colours of the template, even from answers kept before there was no choice', async () => {
    window.sessionStorage.setItem(
      'ssb.wizard.answers',
      JSON.stringify({ ...defaultAnswers('event'), name: 'Ден', palette: 'calm' }),
    );
    loginAsDemo();
    renderApp('/new');
    await question('За какво е сайтът?');
    await waitFor(() =>
      expect(JSON.parse(window.sessionStorage.getItem('ssb.wizard.answers') ?? '{}')).toMatchObject(
        { purpose: 'event', name: 'Ден', palette: templates.event.palette },
      ),
    );
    window.sessionStorage.clear();
  });
});

describe('site preview', () => {
  it('shows the home page as visitors see it, in a frame without scripts', async () => {
    loginAsDemo();
    renderApp('/p/demo-blog/preview');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Преглед на „Моят блог“' }),
    ).toBeInTheDocument();
    const frame = await screen.findByTitle('Сайтът „Моят блог“ както го виждат посетителите');
    expect(frame).toHaveAttribute('sandbox', 'allow-same-origin');
    expect(frame.getAttribute('srcdoc')).toContain('Блогът на Мария');
    expect(frame.getAttribute('srcdoc')).not.toContain('data-block-id');
  });
});
