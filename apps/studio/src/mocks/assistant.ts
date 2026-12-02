import { newBlock } from '@ssb/blocks';
import {
  type Block,
  createBlock,
  createBlockId,
  type Operation,
  type Page,
  walk,
} from '@ssb/schema';
import { createUIMessageStream, createUIMessageStreamResponse } from 'ai';
import { bypass, http, HttpResponse } from 'msw';
import { z } from 'zod';

import { type ApiErrorBody, apiUrl } from '../api/client';
import type { AssistantMessage, Proposal } from '../editor/assistant/proposal';
import { asksToDraw, drawingChangeFromWords } from '../paint/drawings/drawingWords';
import { askDemoArt, asksForDemo, demoSession, startDemoArt, stopDemoArt } from './snailDemo';
import { libraryDrawing } from '../paint/library/drawingLibrary';
import type { MockDb } from './db';

/**
 * A stand-in for B's assistant (B14) in the mock API: it understands a few requests in Bulgarian
 * and English by keywords and answers like the real agent will – text streamed in pieces and the
 * changes as page operations in a `data-proposal` part. No AI and no network.
 */

type Language = 'bg' | 'en';

export interface Reply {
  text: string;
  operations: Operation[];
}

const texts = {
  bg: {
    biggerText:
      'Добре. Предлагам по-едър шрифт за текстовете на страницата, за да се четат по-лесно.',
    biggerHeading: 'Добре. Предлагам по-голямо главно заглавие.',
    contactForm:
      'Добре. Предлагам нов раздел „Контакти“ с форма за контакт преди долната част на страницата. Съобщенията ще идват на имейла от „Управление“ → „Форми“.',
    image:
      'Добре. Предлагам място за снимка под главното заглавие. После сменете снимката и описанието ѝ в настройките.',
    about: 'Добре. Предлагам раздел „За мен“ със заглавие и кратък текст, който после да допишете.',
    removeFooter: 'Добре. Предлагам да махна долната част на страницата.',
    nothing: 'На страницата няма такава част, затова не предлагам промяна.',
    help: 'Мога да променя страницата по ваша молба. Опитайте например: „Направи текста по-голям“, „Добави форма за контакт“, „Добави снимка под заглавието“ или „Добави раздел За мен“.',
    after: 'Вижте промените в прегледа и ги приемете или откажете.',
    contactTitle: 'Пишете ми',
    contactLabel: 'Контакти',
    aboutTitle: 'За мен',
    aboutText: 'Няколко изречения за вас: с какво се занимавате и какво ще намерят хората тук.',
    imageAlt: 'Място за ваша снимка',
    drawing: 'Рисувам: {name}.',
    unknownDrawing:
      'Локалният AI не е свързан. Сега мога да рисувам от готовата библиотека: ракета, къща, котка, слънце и други. Отворете състоянието на връзката над чата за включване на безплатния модел през Ollama.',
    changed: 'Готово.',
  },
  en: {
    biggerText:
      'Sure. I suggest a larger font for the texts of the page, so they are easier to read.',
    biggerHeading: 'Sure. I suggest a larger main heading.',
    contactForm:
      'Sure. I suggest a new “Contact” section with a contact form before the footer. The messages go to the email set in Management → Forms.',
    image:
      'Sure. I suggest a place for a photo under the main heading. Then change the photo and its description in the settings.',
    about:
      'Sure. I suggest an “About me” section with a heading and a short text for you to finish.',
    removeFooter: 'Sure. I suggest removing the footer.',
    nothing: 'The page has no such part, so I suggest no change.',
    help: 'I can change the page when you ask. Try for example: “Make the text bigger”, “Add a contact form”, “Add a photo under the heading” or “Add an About me section”.',
    after: 'See the changes in the preview, then accept or discard them.',
    contactTitle: 'Write to me',
    contactLabel: 'Contact',
    aboutTitle: 'About me',
    aboutText: 'A few sentences about you: what you do and what people will find here.',
    imageAlt: 'A place for your photo',
    drawing: 'Drawing: {name}.',
    unknownDrawing:
      'Local AI is not connected. I can currently draw from the library: a rocket, a house, a cat, the sun and more. Open the connection status above the chat to enable the free model through Ollama.',
    changed: 'Done.',
  },
} as const;

function blocksOf(page: Page, test: (block: Block) => boolean): Block[] {
  const found: Block[] = [];
  walk(page.root, (block) => {
    if (test(block)) found.push(block);
  });
  return found;
}

/** Where a new part of the page goes: at the end of the page, before the footer. */
function beforeFooter(page: Page): { parentId: string; index: number } {
  const footer = page.root.children.findIndex((child) => child.type === 'footer');
  return { parentId: page.root.id, index: footer < 0 ? page.root.children.length : footer };
}

function section(label: string, anchor: string, children: Block[]): Block {
  return newBlock('section', { props: { label, anchor }, children });
}

/** The answer of the stand-in assistant to one request. */
export function planReply(page: Page, request: string, language: Language): Reply {
  const say = texts[language];
  const ask = request.toLocaleLowerCase(language);
  const has = (pattern: RegExp) => pattern.test(ask);
  const reply = (text: string, operations: Operation[]): Reply =>
    operations.length
      ? { text: `${text} ${say.after}`, operations }
      : { text: say.nothing, operations };

  if (has(/по-голям|по-едър|уголеми|bigger|larger/)) {
    if (has(/заглав|heading|title/)) {
      const heading = blocksOf(
        page,
        (block) => block.type === 'heading' && block.props.level === 1,
      )[0];
      return reply(
        say.biggerHeading,
        heading
          ? [
              {
                type: 'updateStyle',
                id: heading.id,
                breakpoint: 'base',
                patch: { fontSize: '3xl' },
              },
            ]
          : [],
      );
    }
    return reply(
      say.biggerText,
      blocksOf(page, (block) => block.type === 'text').map((block) => ({
        type: 'updateStyle',
        id: block.id,
        breakpoint: 'base',
        patch: { fontSize: 'lg' },
      })),
    );
  }
  if (has(/форм|form/)) {
    const place = beforeFooter(page);
    const block = section(say.contactLabel, language === 'bg' ? 'kontakti' : 'contact', [
      newBlock('heading', { props: { text: say.contactTitle, level: 2 } }),
      newBlock('contact-form'),
    ]);
    return reply(say.contactForm, [{ type: 'insert', ...place, block }]);
  }
  if (has(/снимк|картин|image|photo|picture/)) {
    const title = blocksOf(page, (block) => block.type === 'heading' && block.props.level === 1)[0];
    let place = { parentId: page.root.id, index: 0 };
    walk(page.root, (block) => {
      const at = title ? block.children.indexOf(title) : -1;
      if (at >= 0) place = { parentId: block.id, index: at + 1 };
    });
    const image = newBlock('image', {
      props: { src: '/media/your-photo.jpg', alt: say.imageAlt, decorative: false },
    });
    return reply(say.image, [{ type: 'insert', ...place, block: image }]);
  }
  if (has(/за мен|about/)) {
    const block = section(say.aboutTitle, language === 'bg' ? 'za-men' : 'about', [
      newBlock('heading', { props: { text: say.aboutTitle, level: 2 } }),
      newBlock('text', { props: { text: say.aboutText } }),
    ]);
    return reply(say.about, [{ type: 'insert', ...beforeFooter(page), block }]);
  }
  if (has(/махни|изтрий|премахни|remove|delete/) && has(/колонтитул|долна(та)? част|footer/)) {
    const footer = page.root.children.find((child) => child.type === 'footer');
    return reply(say.removeFooter, footer ? [{ type: 'remove', id: footer.id }] : []);
  }
  return { text: say.help, operations: [] };
}

const requestSchema = z.object({
  editRegion: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  rendering: z.enum(['image', 'vector']).optional(),
  messages: z.array(z.object({ role: z.string(), parts: z.array(z.unknown()) })).min(1),
  pageId: z.string().min(1),
  selectedBlockId: z.string().max(100).nullable().optional(),
  language: z.enum(['bg', 'en']).catch('bg'),
  // The painting while it is open: the drawings on it, which changes in words can name.
  canvas: z
    .object({ drawings: z.array(z.object({ id: z.string(), name: z.string() }).loose()) })
    .loose()
    .optional(),
  /** The conversation is making a whole site (see services/agent/src/site). */
  site: z.boolean().optional(),
});

/** Asks for a whole site, in Bulgarian or English. */
export const asksForSite = (said: string) =>
  /(направи|създай|искам|трябва ми)[^.?!]{0,40}сайт|\b(make|build|create)\b[^.?!]{0,40}\b(web ?site|site)\b/i.test(
    said,
  );

/**
 * What the mock answers for a whole site when the snail's server is not running (tests): its
 * questions first, then a small site of one page made of plain blocks, with no pictures.
 */
export function mockSite(said: string, answered: boolean, language: Language) {
  if (!answered)
    return {
      text: language === 'en' ? 'Tell me a little more:' : 'Кажете ми още малко:',
      questions: {
        questions: [
          {
            id: 'name',
            text: language === 'en' ? 'What is it called?' : 'Как се казва?',
            options:
              language === 'en' ? ['The Night Fair', 'You decide'] : ['Нощният панаир', 'Реши ти'],
          },
        ],
      },
    };
  const name =
    said.split('—')[1]?.trim().split('\n')[0] || (language === 'en' ? 'The site' : 'Сайтът');
  const heading = (text: string, level: number) =>
    createBlock('heading', { props: { text, level } });
  const text = (value: string) => createBlock('text', { props: { text: value } });
  return {
    text:
      language === 'en'
        ? `I imagined the site as “${name}”. Look at it and accept it if you like it.`
        : `Измислих сайта като „${name}“. Вижте го и го приемете, ако ви харесва.`,
    proposal: {
      id: createBlockId(),
      world: {
        name,
        idea: language === 'en' ? 'A first sketch of the site.' : 'Първа скица на сайта.',
      },
      direction: { id: 'night-fair', name: language === 'en' ? 'Night fair' : 'Нощен панаир' },
      kit: { id: 'cartoon', name: language === 'en' ? 'Cartoon' : 'Анимационен' },
      tokens: {
        colors: {
          primary: '#c2352b',
          secondary: '#1f5f7a',
          background: '#fff8ef',
          text: '#1f1626',
          accent: '#a5480a',
        },
      },
      pages: [
        {
          title: language === 'en' ? 'Home' : 'Начало',
          blocks: [
            createBlock('navigation', {
              props: {
                brand: name,
                links: `${language === 'en' ? 'Contact' : 'Контакти'} | #kontakti`,
              },
            }),
            createBlock('section', {
              props: { label: name, tone: 'dark', height: 'tall' },
              children: [
                heading(name, 1),
                text(
                  language === 'en'
                    ? 'Two evenings of music and crafts.'
                    : 'Две вечери с музика и занаяти.',
                ),
              ],
            }),
            createBlock('section', {
              props: {
                label: language === 'en' ? 'Contact' : 'Контакти',
                anchor: 'kontakti',
                tone: 'soft',
              },
              children: [
                heading(language === 'en' ? 'Write to us' : 'Пишете ни', 2),
                createBlock('contact-form', {
                  props: { submitLabel: language === 'en' ? 'Send' : 'Изпрати' },
                }),
              ],
            }),
            createBlock('footer', { props: { text: `© ${name}` } }),
          ],
        },
      ],
      art: [],
    },
  };
}

type Writer = Parameters<
  Parameters<typeof createUIMessageStream<AssistantMessage>>[0]['execute']
>[0]['writer'];

/**
 * Draws from the library like the real assistant draws: the start of the drawing, its strokes
 * one by one (transient), then the whole drawing. Nothing the library knows: it says so.
 */
async function drawFromLibrary(
  writer: Writer,
  said: string,
  language: Language,
  pace: () => Promise<unknown>,
): Promise<void> {
  const say = texts[language];
  const drawing = await libraryDrawing(said, language);
  writer.write({ type: 'text-start', id: 'answer' });
  writer.write({
    type: 'text-delta',
    id: 'answer',
    delta: drawing ? say.drawing.replace('{name}', drawing.name) : say.unknownDrawing,
  });
  writer.write({ type: 'text-end', id: 'answer' });
  if (!drawing) return;
  const id = `drawing-${createBlockId()}`;
  const { name, style, place, size, strokes } = drawing;
  writer.write({
    type: 'data-drawing-start',
    data: { id, name, style, place, size },
    transient: true,
  });
  for (const [index, stroke] of strokes.entries()) {
    await pace();
    writer.write({ type: 'data-stroke', data: { drawingId: id, index, stroke }, transient: true });
  }
  writer.write({ type: 'data-drawing', id, data: { id, name, style, place, size, strokes } });
}

/** The words of the last message people wrote. */
function lastRequest(messages: z.infer<typeof requestSchema>['messages']): string {
  const last = messages.findLast((message) => message.role === 'user');
  return (last?.parts ?? [])
    .map((part) => {
      const value = part as { type?: unknown; text?: unknown };
      return value.type === 'text' && typeof value.text === 'string' ? value.text : '';
    })
    .join(' ');
}

function errorResponse(status: number, code: string) {
  const body: ApiErrorBody = { code, message: `Mock API error: ${code}` };
  return HttpResponse.json(body, { status });
}

/**
 * Where the drawing assistant of services/agent listens in development (`pnpm dev` starts it):
 * `VITE_AGENT_URL`, else its own port. Never in tests, which give their own.
 */
function defaultAgentUrl(): string | undefined {
  const url = import.meta.env.VITE_AGENT_URL as string | undefined;
  if (url || import.meta.env.MODE === 'test') return url || undefined;
  return '/__assistant';
}

/** Sends a drawing request to the drawing assistant of services/agent, past the mock. */
async function toAgent(agentUrl: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  return fetch(
    bypass(
      new Request(
        new URL(
          `${agentUrl}${agentUrl.startsWith('http') ? '/assistant' : ''}/chat`,
          globalThis.location?.origin ?? 'http://localhost',
        ),
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal,
        },
      ),
    ),
  );
}

export interface AssistantMockOptions {
  /**
   * The drawing assistant to send drawing requests to (`VITE_AGENT_URL`, e.g.
   * http://127.0.0.1:8100 from `pnpm --filter @ssb/agent dev`); none: the library draws.
   */
  agentUrl?: string;
  send?: (agentUrl: string, body: unknown, signal?: AbortSignal) => Promise<Response>;
}

/**
 * `POST /projects/{projectId}/assistant/chat` (docs/api/openapi.yaml 0.6.0): the AI SDK's UI
 * message stream. `pace` waits between the streamed words (none in tests).
 */
export function assistantHandlers(
  db: MockDb,
  pace: () => Promise<unknown>,
  { agentUrl = defaultAgentUrl(), send = toAgent }: AssistantMockOptions = {},
) {
  /** Passes a request about a picture's job on to the snail's server, past the mock. */
  const toArtJob = async (request: Request, job: string) => {
    if (!db.sessionUser()) return errorResponse(401, 'unauthorized');
    const post = request.method === 'POST';
    const body: unknown = post ? await request.json().catch(() => null) : null;
    // Without the snail's server, the pictures of the kept conversation are painted here.
    const demo = async () => {
      const id = decodeURIComponent(job.slice(1));
      if (post) {
        const started = startDemoArt(body);
        return started ? HttpResponse.json({ id: started }, { status: 202 }) : null;
      }
      if (request.method === 'DELETE')
        return stopDemoArt(id) ? HttpResponse.json({ state: 'stopped' }) : null;
      const answer = await askDemoArt(id);
      return answer ? HttpResponse.json(answer) : null;
    };
    const offline = async () => (await demo()) ?? errorResponse(503, 'drawing_service_offline');
    if (!agentUrl || job.startsWith('/demo-')) return offline();
    const answer = await fetch(
      bypass(
        new Request(
          new URL(
            `${agentUrl}${agentUrl.startsWith('http') ? '/assistant' : ''}/art${job}`,
            globalThis.location?.origin ?? 'http://localhost',
          ),
          {
            method: request.method,
            ...(post
              ? {
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify(body),
                }
              : {}),
            signal: request.signal,
          },
        ),
      ),
    ).catch(() => null);
    return answer && answer.status < 500 ? answer : ((await demo()) ?? answer ?? offline());
  };
  return [
    http.post<{ projectId: string }>(
      apiUrl('/projects/:projectId/assistant/chat'),
      async ({ params, request }) => {
        const user = db.sessionUser();
        if (!user) return errorResponse(401, 'unauthorized');
        const parsed = requestSchema.safeParse(await request.json().catch(() => ({})));
        if (!parsed.success) return errorResponse(400, 'validation_failed');
        const stored = db.getPage(user.id, params.projectId, parsed.data.pageId);
        if (!stored) return errorResponse(404, 'not_found');

        // Drawing on the painting: a change of a drawing there, or a new drawing.
        const said = lastRequest(parsed.data.messages);
        const language = parsed.data.language;
        const candidate = drawingChangeFromWords(said, parsed.data.canvas?.drawings ?? []);
        const imageChange =
          parsed.data.rendering === 'image' &&
          (candidate?.change === 'recolor' || candidate?.change === 'restyle');
        const change = imageChange ? null : candidate;
        // While the painting is open, everything but a change the mock makes on the page is for
        // the drawing assistant ("добави пламъци на ракетата").
        const forPage =
          (!parsed.data.canvas ||
            /сайт|страниц|заглав|шрифт|текст|форм[ауы]|раздел|website|web page|heading|font|text|form|section/i.test(
              said,
            )) &&
          planReply(stored.page, said, language).operations.length > 0;
        if (
          agentUrl &&
          !change &&
          (parsed.data.rendering === 'image' ||
            asksToDraw(said) ||
            (parsed.data.canvas && !forPage))
        ) {
          // The real assistant, past the mock. When it is not running or has no key, the mock
          // answers what it can (a change of the page, a site), but never draws a picture.
          const { messages, canvas, rendering } = parsed.data;
          const wantsPicture =
            rendering === 'image' && (asksToDraw(said) || Boolean(canvas && !forPage));
          const answer = await send(
            agentUrl,
            {
              messages,
              language,
              canvas,
              rendering,
              page: stored.page,
              pageVersion: stored.version,
              selectedBlockId: parsed.data.selectedBlockId,
              editRegion: parsed.data.editRegion,
              ...(parsed.data.site ? { site: true } : {}),
            },
            request.signal,
          ).catch(() => null);
          // A configured provider's quota/key/validation problem must reach the user, rather
          // than silently substituting an unrelated library icon for their detailed request.
          if (answer) {
            const problem = !answer.ok
              ? ((await answer
                  .clone()
                  .json()
                  .catch(() => ({}))) as { code?: string })
              : null;
            const offline = !answer.ok && !problem?.code && [502, 503, 504].includes(answer.status);
            if (!offline && problem?.code !== 'drawing_key_missing') return answer;
          }
          if (wantsPicture) return errorResponse(503, 'drawing_service_offline');
        }
        if (parsed.data.site || asksForSite(said)) {
          if (asksForDemo(said)) {
            const { text, concept, proposal, steps } = demoSession();
            const stream = createUIMessageStream<AssistantMessage>({
              execute: async ({ writer }) => {
                writer.write({ type: 'start' });
                for (const { phase, paces } of steps) {
                  writer.write({
                    type: 'data-site-progress',
                    data: { phase, ...(phase === 'words' ? { page: 1, pages: 1 } : {}) },
                    transient: true,
                  });
                  for (let count = 0; count < paces; count += 1) await pace();
                  if (phase === 'concept')
                    writer.write({ type: 'data-site-concept', data: concept, transient: true });
                }
                writer.write({ type: 'text-start', id: 'answer' });
                writer.write({ type: 'text-delta', id: 'answer', delta: text });
                writer.write({ type: 'text-end', id: 'answer' });
                writer.write({ type: 'data-site-proposal', id: proposal.id, data: proposal });
                writer.write({ type: 'finish' });
              },
            });
            return createUIMessageStreamResponse({ stream });
          }
          const answered =
            parsed.data.messages.filter((message) => message.role === 'user').length > 1;
          const made = mockSite(said, answered, language);
          const stream = createUIMessageStream<AssistantMessage>({
            execute: async ({ writer }) => {
              writer.write({ type: 'start' });
              writer.write({ type: 'text-start', id: 'answer' });
              writer.write({ type: 'text-delta', id: 'answer', delta: made.text });
              writer.write({ type: 'text-end', id: 'answer' });
              if ('questions' in made && made.questions)
                writer.write({ type: 'data-site-questions', data: made.questions });
              if ('proposal' in made && made.proposal)
                writer.write({
                  type: 'data-site-proposal',
                  id: made.proposal.id,
                  data: made.proposal,
                });
              writer.write({ type: 'finish' });
            },
          });
          return createUIMessageStreamResponse({ stream });
        }
        if (change || asksToDraw(said)) {
          const stream = createUIMessageStream<AssistantMessage>({
            execute: async ({ writer }) => {
              writer.write({ type: 'start' });
              if (change) {
                writer.write({ type: 'text-start', id: 'answer' });
                writer.write({ type: 'text-delta', id: 'answer', delta: texts[language].changed });
                writer.write({ type: 'text-end', id: 'answer' });
                writer.write({ type: 'data-drawing-change', data: change, transient: true });
              } else {
                await drawFromLibrary(writer, said, language, pace);
              }
              writer.write({ type: 'finish' });
            },
          });
          return createUIMessageStreamResponse({ stream });
        }

        const { text, operations } = planReply(
          stored.page,
          lastRequest(parsed.data.messages),
          parsed.data.language,
        );
        const proposal: Proposal | null = operations.length
          ? {
              id: createBlockId(),
              pageId: stored.page.id,
              baseVersion: stored.version,
              operations,
            }
          : null;

        const stream = createUIMessageStream<AssistantMessage>({
          execute: async ({ writer }) => {
            writer.write({ type: 'start' });
            writer.write({ type: 'text-start', id: 'answer' });
            for (const word of text.split(/(?<= )/)) {
              await pace();
              writer.write({ type: 'text-delta', id: 'answer', delta: word });
            }
            writer.write({ type: 'text-end', id: 'answer' });
            if (proposal) writer.write({ type: 'data-proposal', id: proposal.id, data: proposal });
            writer.write({ type: 'finish' });
          },
        });
        return createUIMessageStreamResponse({ stream });
      },
    ),
    // A picture is a job on the snail's server: started here, then asked about every few
    // seconds (short requests, so the browser never stops one in the middle).
    http.post<{ projectId: string }>(apiUrl('/projects/:projectId/assistant/art'), ({ request }) =>
      toArtJob(request, ''),
    ),
    http.all<{ projectId: string; job: string }>(
      apiUrl('/projects/:projectId/assistant/art/:job'),
      ({ request, params }) => toArtJob(request, `/${encodeURIComponent(params.job)}`),
    ),
  ];
}
