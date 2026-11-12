import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { newBlock } from '@ssb/blocks';
import { applyOps, createPage, findBlock } from '@ssb/schema';
import { describe, expect, it, vi } from 'vitest';

import { converse } from './conversation.js';
import { createDrawingServer } from './drawing/http.js';
import type { DrawingRequest } from './drawing/protocol.js';

const page = createPage({
  id: 'home',
  title: 'Моят сайт',
  children: [
    newBlock('navigation', { id: 'menu' }),
    newBlock('section', {
      id: 'hero',
      children: [
        newBlock('heading', { id: 'title', props: { text: 'Здравей', level: 1 } }),
        newBlock('text', { id: 'copy', props: { text: 'Описание' } }),
      ],
    }),
  ],
});
const request: DrawingRequest = {
  language: 'bg',
  rendering: 'image',
  page,
  pageVersion: 7,
  selectedBlockId: 'title',
  messages: [{ role: 'user', parts: [{ type: 'text', text: 'Смени цвета на хедъра на син' }] }],
  canvas: { width: 1000, height: 600, selected: null, drawings: [] },
};
const settings = { provider: 'groq' as const, apiKey: 'test', model: 'test', timeoutMs: 1000 };
const response = (value: unknown) =>
  new Response(
    JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(value) } }],
    }),
  );
const tools = (...calls: { name: string; input: unknown }[]) => ({
  task: 'page',
  text: '',
  toolCalls: calls.map((call, index) => ({ id: String(index), ...call })),
});

describe('snail conversation and website changes', () => {
  it('finishes a checked complete mutation batch with just one provider request', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        ...tools({ name: 'update_style', input: { id: 'title', patch: { textAlign: 'right' } } }),
        done: true,
        text: 'Предлагам заглавието вдясно.',
      }),
    );
    const result = await converse(request, settings, new AbortController().signal, send);
    expect(result?.proposal?.operations).toHaveLength(1);
    expect(result?.text).toBe('Предлагам заглавието вдясно.');
    expect(send).toHaveBeenCalledOnce();
  });
  it('proposes a named header colour with paint open, with no image key or image generation', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        response(
          tools({
            name: 'update_style',
            input: { id: 'menu', patch: { backgroundColor: '#1d4ed8', color: '#ffffff' } },
          }),
        ),
      )
      .mockResolvedValueOnce(response({ task: 'page', text: 'Предлагам син фон на хедъра.' }));
    const server = createDrawingServer({ settings, send, env: {} });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const result = await fetch(
        `http://127.0.0.1:${(server.address() as AddressInfo).port}/assistant/chat`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(request),
        },
      );
      const stream = await result.text();
      expect(result.status).toBe(200);
      expect(stream).toContain('data-proposal');
      expect(stream).toContain('"baseVersion":7');
      expect(stream).toContain('"id":"menu","breakpoint":"base"');
      expect(stream).not.toContain('data-drawing-start');
      expect(
        send.mock.calls.every(([url]) => String(url).startsWith('https://api.groq.com/')),
      ).toBe(true);
      expect(page.root.children[0]!.style).toEqual({});
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });

  it('moves and aligns real blocks and adds content as one validated proposal', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        response(
          tools(
            { name: 'update_style', input: { id: 'title', patch: { textAlign: 'right' } } },
            { name: 'move_block', input: { id: 'copy', newParentId: 'hero', index: 0 } },
            {
              name: 'insert_block',
              input: {
                parentId: 'hero',
                index: 2,
                type: 'button',
                props: { label: 'Свържи се', href: '#contacts' },
              },
            },
          ),
        ),
      )
      .mockResolvedValueOnce(response({ task: 'page', text: 'Вижте предложените промени.' }));
    const result = await converse(request, settings, new AbortController().signal, send);
    expect(result?.proposal?.operations).toHaveLength(3);
    const changed = applyOps(page, result!.proposal!.operations).page;
    expect(findBlock(changed, 'title')?.block.style.base?.textAlign).toBe('right');
    expect(findBlock(changed, 'hero')?.block.children[0]!.id).toBe('copy');
    expect(findBlock(changed, 'hero')?.block.children.at(-1)?.type).toBe('button');
  });

  it.each(['chat', 'drawing'] as const)(
    'routes %s explicitly without turning it into page operations',
    async (task) => {
      const send = vi.fn<typeof fetch>().mockResolvedValue(response({ task, text: 'Здравей!' }));
      const result = await converse(request, settings, new AbortController().signal, send);
      expect(result?.task).toBe(task);
      expect(result?.proposal).toBeNull();
    },
  );

  it('rejects invalid styles and lets the model repair the tool call', async () => {
    const send = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        response(
          tools({ name: 'update_style', input: { id: 'missing', patch: { color: '#ff0000' } } }),
        ),
      )
      .mockResolvedValueOnce(
        response(
          tools({ name: 'update_style', input: { id: 'title', patch: { color: '#ff0000' } } }),
        ),
      )
      .mockResolvedValueOnce(response({ task: 'page', text: 'Предлагам червено заглавие.' }));
    const result = await converse(request, settings, new AbortController().signal, send);
    expect(result?.proposal?.operations).toHaveLength(1);
    expect(result?.proposal?.operations[0]).toMatchObject({ type: 'updateStyle', id: 'title' });
    const envelope = JSON.parse(String(send.mock.calls[1]![1]?.body)) as {
      messages: { content: string }[];
    };
    const sent = JSON.parse(envelope.messages[1]!.content) as {
      conversation: { content: string }[];
    };
    expect(JSON.parse(sent.conversation.at(-1)!.content)).toMatchObject({ ok: false });
  });
});
