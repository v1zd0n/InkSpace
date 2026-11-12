import { registry } from '@ssb/blocks';
import { applyOps, findBlock, validate } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { describe, expect, it } from 'vitest';

import { AssistantUnavailableError, runAssistant } from './assistant.js';
import { fakeModel, type ModelTurn } from './model.js';
import { pageOutline } from './outline.js';

const page = fixtures.smallBusiness;
const user = (text: string) => [{ role: 'user' as const, content: text }];
const call = (name: string, input: object, id = name): ModelTurn => ({
  toolCalls: [{ id, name, input }],
});
const say = (text: string): ModelTurn => ({ text, toolCalls: [] });

describe('pageOutline', () => {
  it('lists every block with its id, indented by depth', () => {
    const text = pageOutline(page);
    expect(text.split('\n')[0]).toBe('Page "Пекарна „Слънце“" (/)');
    expect(text).toContain('  [hero] section');
    expect(text).toContain('    [hero-title] heading h1: Пекарна „Слънце“');
  });
});

describe('runAssistant', () => {
  it('reads the outline and proposes a valid operation, leaving the page untouched', async () => {
    const model = fakeModel([
      call('read_outline', {}),
      call('update_props', { id: 'hero-title', props: { text: 'Пекарна „Слънце“ от 1998' } }),
      say('Промених главното заглавие.'),
    ]);
    const before = structuredClone(page);
    const result = await runAssistant({
      model,
      page,
      registry,
      messages: user('По-дълго заглавие'),
    });

    expect(result.text).toBe('Промених главното заглавие.');
    expect(result.proposal).toEqual({
      pageId: page.id,
      operations: [
        { type: 'updateProps', id: 'hero-title', patch: { text: 'Пекарна „Слънце“ от 1998' } },
      ],
    });
    expect(page).toEqual(before);
    // The model saw the outline as the answer of its first tool call.
    const second = model.requests[1]!.messages.at(-1)!;
    expect(second).toMatchObject({ role: 'tool', toolCallId: 'read_outline' });
    expect(second.content).toContain('[hero-title] heading h1');
  });

  it('tells the model why an operation does not fit, so it can try again', async () => {
    const model = fakeModel([
      call('update_props', { id: 'hero-title', props: { text: '' } }, 'a'),
      call('update_props', { id: 'missing', props: { text: 'x' } }, 'b'),
      call('insert_block', { parentId: 'hero', index: 0, type: 'no-such-block' }, 'c'),
      call('insert_block', { parentId: 'hero-title', index: 0, type: 'text' }, 'd'),
      call('update_props', { id: 'hero-title', props: { text: 'Добре дошли' } }, 'e'),
      say('Готово.'),
    ]);
    const result = await runAssistant({
      model,
      page,
      registry,
      messages: user('Смени заглавието'),
    });

    const answers = model.requests.slice(1).map((request) => {
      const last = request.messages.at(-1)!;
      return JSON.parse(last.content ?? '') as { ok: boolean; error?: string };
    });
    expect(answers.slice(0, 4).map((answer) => answer.ok)).toEqual([false, false, false, false]);
    expect(answers[4]!.ok).toBe(true);
    expect(result.proposal!.operations).toEqual([
      { type: 'updateProps', id: 'hero-title', patch: { text: 'Добре дошли' } },
    ]);
  });

  it('builds on its own earlier operations: insert a block, then change it', async () => {
    let insertedId = '';
    const model = fakeModel([
      call('insert_block', {
        parentId: 'hours',
        index: 2,
        type: 'text',
        props: { text: 'Почивен ден: понеделник' },
      }),
      (request) => {
        const answer = JSON.parse(request.messages.at(-1)!.content ?? '') as { id: string };
        insertedId = answer.id;
        return call('update_props', { id: insertedId, props: { text: 'Почивен ден: неделя' } });
      },
      say('Добавих почивния ден.'),
    ]);
    const result = await runAssistant({ model, page, registry, messages: user('Почивен ден') });

    const ops = result.proposal!.operations;
    expect(ops.map((op) => op.type)).toEqual(['insert', 'updateProps']);
    const after = applyOps(page, ops).page;
    expect(validate(after, registry).ok).toBe(true);
    expect(findBlock(after, insertedId)!.block.props.text).toBe('Почивен ден: неделя');
  });

  it('moves and removes blocks with checked operations', async () => {
    const model = fakeModel([
      call('move_block', { id: 'hours', newParentId: 'root', index: 0 }),
      call('remove_block', { id: 'hero-photo' }),
      say('Готово.'),
    ]);
    const result = await runAssistant({ model, page, registry, messages: user('Подреди') });
    expect(result.proposal!.operations).toEqual([
      { type: 'move', id: 'hours', newParentId: 'root', index: 0 },
      { type: 'remove', id: 'hero-photo' },
    ]);
  });

  it('answers without a proposal when nothing changes', async () => {
    const model = fakeModel([call('read_block', { id: 'hero-text' }), say('Текстът е кратък.')]);
    const result = await runAssistant({ model, page, registry, messages: user('Какво пише?') });
    expect(result.proposal).toBeNull();
    const answer = JSON.parse(model.requests[1]!.messages.at(-1)!.content ?? '');
    expect(answer).toMatchObject({ ok: true, block: { id: 'hero-text', type: 'text' } });
  });

  it('gives the model the tools with JSON schemas and the list of block types', async () => {
    const model = fakeModel([call('list_block_types', {}), say('')]);
    await runAssistant({ model, page, registry, messages: user('?') });
    const tools = model.requests[0]!.tools;
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'insert_block',
      'list_block_types',
      'move_block',
      'read_block',
      'read_outline',
      'remove_block',
      'update_props',
      'update_style',
    ]);
    expect(tools.find((tool) => tool.name === 'update_props')!.inputSchema).toMatchObject({
      type: 'object',
      required: ['id', 'props'],
    });
    expect(model.requests[0]!.system).toContain('operations');
    const types = JSON.parse(model.requests[1]!.messages.at(-1)!.content ?? '') as {
      types: { type: string; purpose: string }[];
    };
    expect(types.types.map((entry) => entry.type)).toContain('heading');
  });

  it('answers an unknown tool or bad tool input with an error, and goes on', async () => {
    const model = fakeModel([
      call('delete_everything', {}),
      call('update_props', { id: 42 }),
      say('Не мога.'),
    ]);
    const result = await runAssistant({ model, page, registry, messages: user('x') });
    const errors = model.requests
      .slice(1)
      .map((request) => JSON.parse(request.messages.at(-1)!.content ?? '').error as string);
    expect(errors[0]).toMatch(/unknown tool/i);
    expect(errors[1]).toMatch(/input/i);
    expect(result.text).toBe('Не мога.');
  });

  it('stops a model that keeps calling tools', async () => {
    const model = fakeModel(() => call('read_outline', {}));
    const result = await runAssistant({ model, page, registry, messages: user('x'), maxSteps: 3 });
    expect(model.requests).toHaveLength(3);
    expect(result.stoppedEarly).toBe(true);
  });

  it('reports a model that fails as unavailable', async () => {
    const model = fakeModel(() => {
      throw new Error('network');
    });
    await expect(
      runAssistant({ model, page, registry, messages: user('x') }),
    ).rejects.toBeInstanceOf(AssistantUnavailableError);
  });
});
