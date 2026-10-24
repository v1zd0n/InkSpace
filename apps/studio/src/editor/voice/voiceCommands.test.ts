import { defaultTokens, findBlock } from '@ssb/schema';
import { fixtures } from '@ssb/schema/fixtures';
import { parseCommand } from '@ssb/voice';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { i18n } from '../../i18n';
import { useEditorStore } from '../editorStore';
import { runVoiceCommand, type VoiceContext, type VoiceSession } from './voiceCommands';

const store = () => useEditorStore.getState();
const blockOf = (id: string) => findBlock(store().page!, id)?.block;

function context(overrides: Partial<VoiceContext> = {}): VoiceContext {
  return {
    t: i18n.t.bind(i18n),
    language: 'bg',
    publish: vi.fn(async () => ({
      kind: 'published' as const,
      result: { publishedAt: '2026-10-19T10:00:00.000Z', url: 'https://demo-blog.example' },
    })),
    save: vi.fn(async () => 'saved' as const),
    stopListening: vi.fn(),
    askAssistant: vi.fn(() => true),
    ...overrides,
  };
}

/** Says a phrase to the editor, as speech recognition would hand it over. */
async function say(heard: string, session: VoiceSession = { pending: null }, ctx = context()) {
  return runVoiceCommand(parseCommand(heard, { language: 'bg' }), heard, session, ctx);
}

beforeEach(() => {
  store().loadPage({
    projectId: 'demo-blog',
    site: {
      settings: { name: 'Моят блог', language: 'bg' },
      tokens: defaultTokens,
      pages: [{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }],
    },
    page: fixtures.blogHome,
    version: 1,
  });
});

describe('voice commands in the editor', () => {
  it('adds a block after the selected one and selects it, as one undo step', async () => {
    store().selectBlock('hero-title');
    const reply = await say('добави снимка');
    const hero = blockOf('hero')!;
    expect(hero.children[1]?.type).toBe('image');
    expect(store().selectedBlockId).toBe(hero.children[1]?.id);
    expect(reply.text).toMatch(/^Добавен: Снимка\. Позиция 2 от 5 в „Секция: Начало“\.$/);
    expect(store().history.past).toHaveLength(1);
  });

  it('asks for a selection first where a command needs one', async () => {
    expect((await say('изтрий')).text).toBe(
      'Първо изберете блок – кажете например „първи блок“ или „иди на заглавието“.',
    );
  });

  it('deletes the selected block, selects a neighbour and says how to take it back', async () => {
    store().selectBlock('hero-photo');
    const reply = await say('изтрий');
    expect(blockOf('hero-photo')).toBeUndefined();
    expect(store().selectedBlockId).toBe('hero-cta');
    expect(reply.text).toBe(
      'Изтрито: Снимка: Мария пред Античния театър в Пловдив. Кажете „отмени“, ако сбъркахте.',
    );
    expect((await say('отмени')).text).toMatch(/^Отменено: изтриване на/);
    expect(blockOf('hero-photo')).toBeDefined();
  });

  it('moves the selected block and says where it is now', async () => {
    store().selectBlock('hero-intro');
    expect((await say('премести нагоре')).text).toMatch(/^Преместено: Текст: .*Позиция 1 от 4/);
    expect((await say('премести нагоре')).text).toBe('Блокът вече е най-отгоре.');
  });

  it('makes text bigger and smaller step by step, within the scale', async () => {
    store().selectBlock('hero-title');
    expect((await say('направи текста по-голям')).text).toBe(
      '„Размер на текста“ на „Заглавие, ниво 1: Блогът на Мария“: Голям.',
    );
    expect(blockOf('hero-title')!.style.base).toEqual({ fontSize: 'lg' });
    await say('по-малък текст');
    await say('по-малък текст');
    expect((await say('по-малък текст')).text).toBe('Текстът вече е най-малкият.');
    store().selectBlock('hero');
    expect((await say('направи текста по-голям')).text).toMatch(/няма размер на текста/);
  });

  it('changes colours and warns when the text becomes hard to read', async () => {
    store().selectBlock('hero-title');
    expect((await say('направи го синьо')).text).toBe(
      '„Цвят на текста“ на „Заглавие, ниво 1: Блогът на Мария“: син.',
    );
    expect(blockOf('hero-title')!.style.base).toEqual({ color: '#1565c0' });
    expect((await say('направи го бяло')).text).toMatch(
      /Внимание: текстът се чете трудно \(1:1\)\.$/,
    );
    store().selectBlock('hero');
    expect((await say('направи фона жълт')).text).toBe('„Цвят на фона“ на „Секция: Начало“: жълт.');
  });

  it('aligns and makes letters bold', async () => {
    store().selectBlock('hero-intro');
    expect((await say('подравни вдясно')).text).toMatch(/„Подравняване“ на „Текст: .*“: Вдясно\.$/);
    expect((await say('удебели')).text).toMatch(/„Дебелина на буквите“ на .*: Удебелени\.$/);
    expect(blockOf('hero-intro')!.style.base).toEqual({ textAlign: 'right', fontWeight: 'bold' });
  });

  it('goes through the blocks in reading order and to a kind of block', async () => {
    const first = await say('първи блок');
    expect(store().selectedBlockId).toBe('hero');
    // A new selection says itself; the reply is only spoken.
    expect(first.announce).toBe(false);
    await say('следващ блок');
    expect(store().selectedBlockId).toBe('hero-title');
    await say('назад');
    expect(store().selectedBlockId).toBe('hero');
    await say('последния');
    expect(store().selectedBlockId).toBe('footer-mail');
    expect((await say('следващ блок')).text).toBe('Това е последният блок.');
    await say('иди на снимката');
    expect(store().selectedBlockId).toBe('hero-photo');
    expect((await say('иди на видео')).text).toBe('На страницата няма „Видео“.');
  });

  it('describes the page and the selected block', async () => {
    const summary = (await say('опиши страницата')).text;
    expect(summary).toMatch(/^Страницата „Блогът на Мария“ има 3 части/);
    expect(summary).toMatch(/Кажете „опиши подробно“, за да чуете всяка част\.$/);
    const detailed = (await say('опиши подробно')).text;
    expect(detailed).toContain('Част 3 от 3: долна част „© 2026 Мария Петрова“.');
    expect(detailed).not.toContain('опиши подробно');
    expect((await say('къде съм')).text).toBe('Нищо не е избрано.');
    store().selectBlock('hero-title');
    expect((await say('къде съм')).text).toBe(
      'Заглавие, ниво 1: Блогът на Мария. Позиция 1 от 4 в „Секция: Начало“.',
    );
  });

  it('changes the view and saves', async () => {
    expect((await say('покажи на телефон')).text).toBe('Изглед: Телефон.');
    expect(store().device).toBe('phone');
    const ctx = context();
    expect((await say('запази', { pending: null }, ctx)).text).toBe('Всичко е записано.');
    expect(ctx.save).toHaveBeenCalled();
  });

  it('asks before publishing and publishes only after "да"', async () => {
    const session: VoiceSession = { pending: null };
    const ctx = context();
    expect((await say('публикувай', session, ctx)).text).toBe(
      'Да публикувам ли сайта? Кажете „да“ или „не“.',
    );
    expect(ctx.publish).not.toHaveBeenCalled();
    expect((await say('да', session, ctx)).text).toBe(
      'Сайтът е публикуван на адрес https://demo-blog.example.',
    );
    expect(ctx.publish).toHaveBeenCalledTimes(1);

    await say('публикувай', session, ctx);
    expect((await say('не', session, ctx)).text).toBe('Добре, отказах.');
    await say('публикувай', session, ctx);
    // Another command drops the question.
    expect((await say('опиши страницата', session, ctx)).text).toMatch(/^Страницата/);
    expect((await say('да', session, ctx)).text).toBe('Няма какво да потвърдите.');
    expect(ctx.publish).toHaveBeenCalledTimes(1);
  });

  it('gives words that are no command to the assistant, or says it did not understand', async () => {
    const ctx = context();
    expect((await say('напиши стихотворение за морето', { pending: null }, ctx)).text).toBe(
      'Това не е команда, затова питам асистента: „напиши стихотворение за морето“.',
    );
    expect(ctx.askAssistant).toHaveBeenCalledWith('напиши стихотворение за морето');
    const offline = context({ askAssistant: () => false });
    expect((await say('какво е времето', { pending: null }, offline)).text).toBe(
      'Не разбрах „какво е времето“. Кажете „помощ“, за да чуете какво мога.',
    );
  });

  it('says what can be said and stops listening on request', async () => {
    expect((await say('помощ')).text).toMatch(/^Можете да кажете например: добави заглавие/);
    const ctx = context();
    expect((await say('спри да слушаш', { pending: null }, ctx)).text).toBe('Спрях да слушам.');
    expect(ctx.stopListening).toHaveBeenCalled();
  });
});
