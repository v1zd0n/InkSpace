import { findBlock } from '@ssb/schema';
import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl } from '../../api/client';
import { usePaintBridge } from '../../paint/drawings/paintBridge';
import { PaintEngine, type PaintOptions } from '../../paint/PaintEngine';
import { installFakeCanvas } from '../../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { assistantHandlers } from '../../mocks/assistant';
import { mockDb, server } from '../../test/server';
import { useDock } from '../dock/dockStore';
import { useEditorStore } from '../editorStore';
import { useAssistantStore } from './assistantStore';
import { type AssistantMessage, messageContent } from './proposal';
import { selectionScope, useSelectionScope } from '../../workspace/selection';
import { artworkScope, useArtworkScope } from '../../workspace/artworkScope';
import type { Drawing } from '@ssb/paint';

const paintOptions: PaintOptions = {
  tool: 'brush',
  brush: 'brush',
  line: 'straight',
  shape: 'rect',
  filled: false,
  paint: { color: '#2a2522', size: 8, opacity: 1 },
  symmetry: false,
  font: 'sans-serif',
};

const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

/** The editor of the demo blog with the chat with the assistant open. */
async function openAssistant() {
  loginAsDemo();
  const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  await user.click(screen.getByRole('button', { name: 'Попитай асистента' }));
  return { user, log: screen.getByRole('log', { name: 'Разговор с асистента' }) };
}

const sectionsOf = () => useEditorStore.getState().page?.root.children.map((child) => child.type);

describe('messageContent', () => {
  it('joins the text parts and finds the proposal', () => {
    const proposal = {
      id: 'p1',
      pageId: 'home',
      baseVersion: 1,
      operations: [{ type: 'remove' as const, id: 'footer' }],
    };
    const message: AssistantMessage = {
      id: 'm1',
      role: 'assistant',
      parts: [
        { type: 'text', text: 'Добре. ' },
        { type: 'data-proposal', id: 'p1', data: proposal },
        { type: 'text', text: 'Вижте прегледа.' },
      ],
    };
    expect(messageContent(message)).toEqual({
      text: 'Добре. Вижте прегледа.',
      proposal,
      drawing: null,
      questions: null,
      site: null,
    });
  });
});

describe('the chat window', () => {
  it('opens from the button with the snail, takes focus and closes back to the button', async () => {
    loginAsDemo();
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const launcher = screen.getByRole('button', { name: 'Попитай асистента' });
    expect(launcher).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Асистент' })).toBeNull();

    await user.click(launcher);
    const chat = screen.getByRole('region', { name: 'Асистент' });
    expect(launcher).toHaveAttribute('aria-expanded', 'true');
    expect(within(chat).getByRole('textbox', { name: 'Вашата молба' })).toHaveFocus();
    // The pictures of the snail are decoration: the words say who it is.
    expect(within(chat).getByRole('heading', { level: 2, name: 'Асистент' })).toBeInTheDocument();
    for (const picture of chat.querySelectorAll('img')) expect(picture).toHaveAttribute('alt', '');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Асистент' })).toBeNull();
    expect(launcher).toHaveFocus();

    await user.click(launcher);
    await user.click(screen.getByRole('button', { name: 'Затвори чата' }));
    expect(screen.queryByRole('region', { name: 'Асистент' })).toBeNull();
    expect(launcher).toHaveFocus();
  });

  it('sits in the corner of the strip and opens the chat in place of its sections', async () => {
    loginAsDemo();
    // Every section on the right of the site (the layout before the sections were split).
    useDock.getState().moveAll('right');
    const { user } = renderApp('/p/demo-blog/edit?mode=blocks');
    await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
    const right = screen.getByRole('region', { name: 'Дясна лента' });
    await user.click(within(right).getByRole('button', { name: 'Попитай асистента' }));
    expect(within(right).getByRole('region', { name: 'Асистент' })).toBeInTheDocument();
    // The sections wait behind the chat (their tools keep running).
    expect(within(right).queryByRole('button', { name: 'Блокове' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Затвори чата' }));
    expect(within(right).getByRole('button', { name: 'Блокове' })).toBeInTheDocument();

    // A folded strip opens for the chat and folds again after it.
    act(() => useDock.getState().setCollapsed('right', true));
    await user.click(within(right).getByRole('button', { name: 'Попитай асистента' }));
    expect(within(right).getByRole('region', { name: 'Асистент' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(within(right).getByRole('button', { name: 'Разгъни лентата' })).toBeInTheDocument();
    expect(within(right).getByRole('button', { name: 'Попитай асистента' })).toHaveFocus();

    act(() => {
      useDock.getState().setCollapsed('right', false);
      useDock.getState().moveAll('left');
    });
    const left = screen.getByRole('region', { name: 'Лява лента' });
    await user.click(within(left).getByRole('button', { name: 'Попитай асистента' }));
    expect(within(left).getByRole('region', { name: 'Асистент' })).toBeInTheDocument();
    act(() => useDock.getState().moveAll('right'));
  });

  it('keeps the conversation when the chat moves to the other strip', async () => {
    const { user, log } = await openAssistant();
    await user.type(screen.getByRole('textbox', { name: 'Вашата молба' }), 'какво можеш?{Enter}');
    expect(await within(log).findByText(/Мога да променя страницата/)).toBeInTheDocument();

    act(() => useDock.getState().moveAll('left'));
    const left = screen.getByRole('region', { name: 'Лява лента' });
    expect(within(left).getByText(/Мога да променя страницата/)).toBeInTheDocument();
    act(() => useDock.getState().moveAll('right'));
  });

  it('keeps the conversation while it is closed', async () => {
    const { user, log } = await openAssistant();
    await user.type(screen.getByRole('textbox', { name: 'Вашата молба' }), 'какво можеш?{Enter}');
    expect(await within(log).findByText(/Мога да променя страницата/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Затвори чата' }));
    await user.click(screen.getByRole('button', { name: 'Попитай асистента' }));
    expect(within(log).getByText(/Мога да променя страницата/)).toBeInTheDocument();
  });

  it('shows the dots of someone typing until the answer starts', async () => {
    let answer: () => void = () => {};
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/chat'), async () => {
        await new Promise<void>((resolve) => (answer = resolve));
        return undefined;
      }),
    );
    const { user } = await openAssistant();
    await user.type(screen.getByRole('textbox', { name: 'Вашата молба' }), 'какво можеш?{Enter}');
    await waitFor(() => expect(document.querySelector('.assistant-typing')).not.toBeNull());
    expect(document.querySelector('.assistant-typing')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: 'Спри' })).toBeInTheDocument();

    answer();
    await waitFor(() => expect(document.querySelector('.assistant-typing')).toBeNull());
  });
});

describe('drawing with the assistant', () => {
  it('draws on the painting what is asked, in front of people, and moves it when asked', async () => {
    const uninstall = installFakeCanvas();
    // Less motion: the strokes appear whole, so the test needs no timing.
    document.documentElement.dataset.motion = 'reduced';
    try {
      const { user, log } = await openAssistant();
      const input = screen.getByRole('textbox', { name: 'Вашата молба' });
      await user.type(input, 'нарисувай ракета горе вляво{Enter}');

      // The paint mode opens, and the answer says what it drew.
      expect(
        await within(log).findByRole('region', { name: 'Нарисувах: Ракета' }),
      ).toHaveTextContent('Илюстрация');
      expect(screen.getByRole('button', { name: 'Рисунка', hidden: true })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      // The drawing is on the painting, listed with where it is (the test page has no layout, so
      // where that is differs from a browser).
      expect(
        await screen.findByRole('button', { name: /^Ракета – /, hidden: true }),
      ).toHaveAttribute('aria-pressed', 'true');
      await waitFor(() => expect(liveText()).toMatch(/^Готово: „Ракета“ е нарисувана /));

      await user.type(input, 'премести ракетата надясно много{Enter}');
      await waitFor(() => expect(liveText()).toMatch(/^„Ракета“ вече е /));
    } finally {
      delete document.documentElement.dataset.motion;
      uninstall();
    }
  });

  it('sends a drawing request to the real drawing assistant when there is one', async () => {
    const sent: unknown[] = [];
    server.use(
      ...assistantHandlers(mockDb, async () => undefined, {
        agentUrl: 'http://agent.test',
        send: async (agentUrl, body) => {
          sent.push({ agentUrl, body });
          return new Response(
            [
              'data: {"type":"start"}',
              'data: {"type":"text-start","id":"t"}',
              'data: {"type":"text-delta","id":"t","delta":"Рисувам котка."}',
              'data: {"type":"text-end","id":"t"}',
              'data: {"type":"finish"}',
              'data: [DONE]',
              '',
            ].join('\n\n'),
            {
              headers: {
                'content-type': 'text/event-stream',
                'x-vercel-ai-ui-message-stream': 'v1',
              },
            },
          );
        },
      }),
    );
    const { user, log } = await openAssistant();
    await user.type(
      screen.getByRole('textbox', { name: 'Вашата молба' }),
      'нарисувай котка{Enter}',
    );
    expect(await within(log).findByText('Рисувам котка.')).toBeInTheDocument();
    expect(sent).toEqual([
      {
        agentUrl: 'http://agent.test',
        body: expect.objectContaining({
          language: 'bg',
          messages: [expect.objectContaining({ role: 'user' })],
        }),
      },
    ]);
  });

  it('keeps the painting unchanged when the illustration service cannot answer', async () => {
    const uninstall = installFakeCanvas();
    document.documentElement.dataset.motion = 'reduced';
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/chat'), () =>
        HttpResponse.json({ code: 'assistant_unavailable', message: 'down' }, { status: 503 }),
      ),
    );
    try {
      const { user } = await openAssistant();
      await user.type(
        screen.getByRole('textbox', { name: 'Вашата молба' }),
        'нарисувай ракета{Enter}',
      );
      expect(await screen.findByRole('alert')).toHaveTextContent('Асистентът не отговори');
      expect(screen.queryByRole('button', { name: /^Ракета – /, hidden: true })).toBeNull();
    } finally {
      delete document.documentElement.dataset.motion;
      uninstall();
    }
  });

  it('says what it cannot draw without the real assistant', async () => {
    const { user, log } = await openAssistant();
    await user.type(
      screen.getByRole('textbox', { name: 'Вашата молба' }),
      'нарисувай дракон{Enter}',
    );
    expect(await within(log).findByText(/^Локалният AI не е свързан/)).toBeInTheDocument();
  });

  it('shows an unavailable illustration service instead of substituting library shapes', async () => {
    const uninstall = installFakeCanvas();
    document.documentElement.dataset.motion = 'reduced';
    server.use(
      ...assistantHandlers(mockDb, async () => undefined, {
        agentUrl: 'http://agent.test',
        send: () => Promise.reject(new TypeError('Failed to fetch')),
      }),
    );
    try {
      const { user } = await openAssistant();
      await user.type(
        screen.getByRole('textbox', { name: 'Вашата молба' }),
        'нарисувай ракета{Enter}',
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Няма връзка със сървъра на охлюва',
      );
      expect(screen.queryByRole('region', { name: 'Нарисувах: Ракета' })).toBeNull();
    } finally {
      delete document.documentElement.dataset.motion;
      uninstall();
    }
  });

  it('forwards chat and named page requests with paint open to the same real assistant', async () => {
    const uninstall = installFakeCanvas();
    document.documentElement.dataset.motion = 'reduced';
    const sent: string[] = [];
    server.use(
      ...assistantHandlers(mockDb, async () => undefined, {
        agentUrl: 'http://agent.test',
        send: async (_agentUrl, body) => {
          const { messages } = body as { messages: { parts: { text?: string }[] }[] };
          sent.push(messages.at(-1)?.parts[0]?.text ?? '');
          return new Response(
            [
              'data: {"type":"start"}',
              'data: {"type":"text-start","id":"t"}',
              'data: {"type":"text-delta","id":"t","delta":"Добавям пламъци."}',
              'data: {"type":"text-end","id":"t"}',
              'data: {"type":"finish"}',
              'data: [DONE]',
              '',
            ].join('\n\n'),
            {
              headers: {
                'content-type': 'text/event-stream',
                'x-vercel-ai-ui-message-stream': 'v1',
              },
            },
          );
        },
      }),
    );
    try {
      const { user, log } = await openAssistant();
      const input = screen.getByRole('textbox', { name: 'Вашата молба' });
      await user.type(input, 'добави пламъци{Enter}');
      expect(await within(log).findByText('Добавям пламъци.')).toBeInTheDocument();
      expect(sent).toEqual(['добави пламъци']);

      // With it open, they are for the drawing assistant; a change of the page still is not.
      const engine = new PaintEngine(1000, 600, 'transparent', paintOptions, {
        change: () => undefined,
        pick: () => undefined,
        askText: () => undefined,
        floating: () => undefined,
      });
      act(() => usePaintBridge.getState().connect(engine, () => undefined));
      await user.type(input, 'добави пламъци{Enter}');
      await waitFor(() => expect(sent).toHaveLength(2));
      await waitFor(() => expect(screen.getByRole('button', { name: 'Изпрати' })).toBeEnabled());
      await user.type(input, 'направи текста по-голям{Enter}');
      await waitFor(() =>
        expect(sent).toEqual(['добави пламъци', 'добави пламъци', 'направи текста по-голям']),
      );
      act(() => usePaintBridge.getState().disconnect(engine));
    } finally {
      delete document.documentElement.dataset.motion;
      uninstall();
    }
  });
});

describe('the assistant', () => {
  it('refuses a model proposal outside the requested selection', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/chat'), async ({ request }) => {
        sent.push(await request.json());
        if (sent.length === 1)
          return HttpResponse.json({ code: 'assistant_unavailable' }, { status: 503 });
        const state = useEditorStore.getState();
        return new Response(
          [
            { type: 'start', messageId: 'outside' },
            {
              type: 'data-proposal',
              id: 'outside',
              data: {
                id: 'outside',
                pageId: state.page!.id,
                baseVersion: state.pageVersion,
                operations: [{ type: 'remove', id: state.page!.root.children.at(-1)!.id }],
              },
            },
            { type: 'finish' },
          ]
            .map((part) => `data: ${JSON.stringify(part)}\n\n`)
            .join('') + 'data: [DONE]\n\n',
          {
            headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
          },
        );
      }),
    );
    const { user, log } = await openAssistant();
    const page = useEditorStore.getState().page!;
    act(() => {
      useSelectionScope.getState().setTarget(selectionScope(page, page.root.children[0]!.id));
      useAssistantStore.getState().ask('Промени заглавието');
    });
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Опитай отново' }));
    const card = await within(log).findByRole('region', { name: 'Предложена промяна' });
    expect(within(card).queryByRole('button', { name: 'Приеми' })).not.toBeInTheDocument();
    expect(useEditorStore.getState().page).toEqual(page);
    expect(useAssistantStore.getState().shown?.scope?.id).toBe(page.root.children[0]!.id);
    expect(sent).toHaveLength(2);
    expect(
      sent.every((body) => JSON.stringify(body).includes('Change ONLY the selected website block')),
    ).toBe(true);
    useSelectionScope.setState({ target: null });
  });
  it('previews a region edit without changing other art and refuses acceptance after the original changes', async () => {
    const uninstall = installFakeCanvas();
    const source: Drawing = {
      id: 'cat',
      name: 'Cat',
      style: { kind: 'illustration' },
      strokes: [],
      box: { x: 0, y: 0, width: 200, height: 200 },
      rotation: 0,
      image: {
        dataUrl: 'data:image/png;base64,YQ==',
        width: 64,
        height: 64,
        prompt: 'a cat',
        model: 'test',
      },
    };
    const sent: Record<string, unknown>[] = [];
    const replacement = {
      id: 'new-cat',
      name: 'Cat',
      style: { kind: 'illustration' },
      strokes: [],
      replaces: 'wrong-target',
      image: { ...source.image, dataUrl: 'data:image/png;base64,Yg==' },
    };
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/chat'), async ({ request }) => {
        sent.push((await request.json()) as Record<string, unknown>);
        return new Response(
          [
            { type: 'start', messageId: 'art-scope' },
            { type: 'data-drawing-start', data: { ...replacement, image: undefined } },
            { type: 'data-drawing', data: replacement },
            { type: 'finish' },
          ]
            .map((part) => `data: ${JSON.stringify(part)}\n\n`)
            .join('') + 'data: [DONE]\n\n',
          {
            headers: { 'content-type': 'text/event-stream', 'x-vercel-ai-ui-message-stream': 'v1' },
          },
        );
      }),
    );
    try {
      const { user } = await openAssistant();
      const engine = new PaintEngine(1000, 600, 'transparent', paintOptions, {
        change: () => undefined,
        pick: () => undefined,
        askText: () => undefined,
        floating: () => undefined,
      });
      engine.addDrawing({ ...source, id: 'other', name: 'Other' });
      engine.addDrawing(source);
      act(() => {
        usePaintBridge.getState().connect(engine, () => undefined);
        useArtworkScope.getState().setTarget(artworkScope(source, [25, 25, 50, 50]));
        useAssistantStore.getState().ask('Добави синя панделка');
      });
      const accept = await screen.findByRole('button', {
        name: 'Добави към платното',
      });
      expect(engine.drawings).toEqual([{ ...source, id: 'other', name: 'Other' }, source]);
      expect(sent[0]?.editRegion).toEqual([25, 25, 50, 50]);
      expect(
        (sent[0]?.canvas as { drawings: { id: string }[] }).drawings.map((item) => item.id),
      ).toEqual(['cat']);
      act(() => {
        engine.changeDrawing('cat', (item) => ({ ...item, name: 'Changed' }));
        usePaintBridge.getState().setDrawings(engine.drawings);
      });
      await user.click(accept);
      await waitFor(() => expect(liveText()).toContain('Избраният елемент вече е променен'));
      expect(engine.drawings[0]!.id).toBe('other');
      expect(engine.drawings[1]!.image?.dataUrl).toBe(source.image!.dataUrl);
    } finally {
      useArtworkScope.setState({ target: null });
      uninstall();
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('proposes a change, shows it in the preview and accepts it as one undo step', async () => {
    const { user, log } = await openAssistant();
    expect(screen.getByText(/Още няма разговор/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Добави форма за контакт' }));

    const proposal = await within(log).findByRole('region', { name: 'Предложена промяна' });
    expect(within(log).getByText('Добави форма за контакт')).toBeInTheDocument();
    expect(within(log).getByText(/Предлагам нов раздел „Контакти“/)).toBeInTheDocument();
    expect(within(proposal).getByRole('listitem')).toHaveTextContent(
      'Ще добави „Секция“ под „Секция: Последни статии“.',
    );
    // The preview shows the proposal; the page itself has not changed yet.
    expect(screen.getByText(/Прегледът показва предложението на асистента/)).toBeInTheDocument();
    expect(sectionsOf()).toEqual(['section', 'section', 'footer']);

    await user.click(within(proposal).getByRole('button', { name: 'Приеми' }));
    expect(sectionsOf()).toEqual(['section', 'section', 'section', 'footer']);
    expect(useEditorStore.getState().history.past).toHaveLength(1);
    expect(within(proposal).getByText('Приложено.')).toBeInTheDocument();
    const undo = within(proposal).getByRole('button', { name: 'Отмени' });
    expect(undo).toHaveFocus();
    expect(screen.queryByText(/Прегледът показва предложението/)).toBeNull();
    await waitFor(() => expect(liveText()).toMatch(/^Промяната е приложена\./));

    await user.click(undo);
    expect(sectionsOf()).toEqual(['section', 'section', 'footer']);
    expect(within(proposal).getByText('Отменено.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Вашата молба' })).toHaveFocus();
  });

  it('sends a written request with Enter and discards the proposal', async () => {
    const { user, log } = await openAssistant();
    const input = screen.getByRole('textbox', { name: 'Вашата молба' });

    await user.type(input, 'Махни долната част{Enter}');
    expect(input).toHaveValue('');
    const proposal = await within(log).findByRole('region', { name: 'Предложена промяна' });
    expect(within(proposal).getByRole('listitem')).toHaveTextContent(
      'Ще махне „Долна част: © 2026 Мария Петрова“.',
    );

    await user.click(within(proposal).getByRole('button', { name: 'Откажи' }));
    expect(within(proposal).getByText('Отказано.')).toBeInTheDocument();
    expect(sectionsOf()).toEqual(['section', 'section', 'footer']);
    expect(useEditorStore.getState().history.past).toHaveLength(0);
    expect(useAssistantStore.getState().shown).toBeNull();
    expect(input).toHaveFocus();
  });

  it('keeps a new line with Shift+Enter and asks for words before sending', async () => {
    const { user, log } = await openAssistant();
    const input = screen.getByRole('textbox', { name: 'Вашата молба' });

    await user.click(screen.getByRole('button', { name: 'Изпрати' }));
    expect(screen.getByText('Напишете какво да промени асистентът.')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');

    await user.type(input, 'Здравей{Shift>}{Enter}{/Shift}какво можеш?');
    expect(input).toHaveValue('Здравей\nкакво можеш?');
    await user.keyboard('{Enter}');
    expect(await within(log).findByText(/Мога да променя страницата/)).toBeInTheDocument();
    expect(within(log).queryByRole('region')).toBeNull();
  });

  it('explains a missing external drawing server instead of a generic failure or a substitute drawing', async () => {
    server.use(
      ...assistantHandlers(mockDb, async () => undefined, {
        agentUrl: 'http://agent.test',
        send: async () => new Response('', { status: 502 }),
      }),
    );
    const { user } = await openAssistant();
    await user.type(screen.getByRole('textbox', { name: 'Вашата молба' }), 'нарисувай куче{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Няма връзка със сървъра на охлюва');
    expect(usePaintBridge.getState().engine).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Моят блог' })).toBeInTheDocument();
  });

  it('explains a broken connection during drawing instead of the generic assistant error', async () => {
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/chat'), () => HttpResponse.error()),
    );
    const { user } = await openAssistant();
    await user.type(screen.getByRole('textbox', { name: 'Вашата молба' }), 'нарисувай куче{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Връзката с генератора беше прекъсната',
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent('Асистентът не отговори');
  });

  it.each([
    ['drawing_review_unavailable', 'проверката му временно не е достъпна'],
    ['drawing_unavailable', 'Генераторът на изображения не завърши рисунката'],
  ])('explains %s without the generic assistant failure', async (code, expected) => {
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/chat'), () =>
        HttpResponse.json({ code }, { status: 503 }),
      ),
    );
    const { user } = await openAssistant();
    await user.type(screen.getByRole('textbox', { name: 'Вашата молба' }), 'нарисувай куче{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
    expect(screen.getByRole('alert')).not.toHaveTextContent('Асистентът не отговори');
  });

  it('says when the assistant fails and tries again on request', async () => {
    let calls = 0;
    server.use(
      http.post(apiUrl('/projects/:projectId/assistant/chat'), () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json({ code: 'assistant_unavailable', message: 'down' }, { status: 503 })
          : undefined;
      }),
    );
    const { user, log } = await openAssistant();

    await user.click(screen.getByRole('button', { name: 'Направи текста по-голям' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Асистентът не отговори. Редакторът работи и без него');

    await user.click(within(alert).getByRole('button', { name: 'Опитай отново' }));
    expect(await within(log).findByText(/по-едър шрифт/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says it is offline and does not send', async () => {
    const { user } = await openAssistant();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Няма връзка с интернет');
    expect(screen.getByRole('button', { name: 'Изпрати' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Добави форма за контакт' })).toBeDisabled();
    // The editor itself still works.
    await user.click(screen.getByRole('button', { name: 'Затвори чата' }));
    await user.click(screen.getByRole('button', { name: 'Настройки' }));
    await user.click(screen.getByRole('tab', { name: 'Блок' }));
    expect(screen.getByRole('tab', { name: 'Блок' })).toHaveAttribute('aria-selected', 'true');
  });

  it('marks a proposal that no longer fits the page', async () => {
    const { user, log } = await openAssistant();
    await user.click(screen.getByRole('button', { name: 'Добави снимка под заглавието' }));
    const proposal = await within(log).findByRole('region', { name: 'Предложена промяна' });

    // Meanwhile the heading under which the photo should go is deleted.
    act(() => {
      useEditorStore.getState().apply([{ type: 'remove', id: 'hero' }], 'изтриване');
    });
    await user.click(within(proposal).getByRole('button', { name: 'Приеми' }));
    expect(within(proposal).getByText(/вече не пасва/)).toBeInTheDocument();
    expect(findBlock(useEditorStore.getState().page!, 'hero')).toBeUndefined();
  });
});
