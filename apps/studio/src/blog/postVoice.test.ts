import { parseCommand, postGrammar } from '@ssb/voice';
import { describe, expect, it, vi } from 'vitest';

import { i18n } from '../i18n';
import { type PostVoiceContext, type PostVoiceSession, runPostCommand } from './postVoice';

const t = i18n.t.bind(i18n);

/** A post editor that records what voice commands asked of it. */
function fakeEditor(overrides: Partial<PostVoiceContext> = {}) {
  const context: PostVoiceContext = {
    t,
    title: () => 'Римският стадион',
    dialog: () => null,
    closeDialog: vi.fn(),
    dictate: vi.fn(),
    format: vi.fn(() => 'on' as const),
    history: vi.fn(() => true),
    openPicture: vi.fn(),
    suggestDescription: vi.fn(async () => 'Предложено описание: Стадионът. Проверете го.'),
    insertPicture: vi.fn(() => 'Снимката е сложена с описание „Стадионът“.'),
    preview: vi.fn(),
    save: vi.fn(async () => true),
    missingDescriptions: () => 0,
    publish: vi.fn(async () => 'Публикувано: „Римският стадион“.'),
    ...overrides,
  };
  const session: PostVoiceSession = { pending: null };
  const say = async (heard: string) => {
    const parsed = parseCommand(heard, { language: 'bg', grammar: postGrammar });
    return runPostCommand(parsed, heard, session, context);
  };
  return { context, session, say };
}

describe('voice commands of the post editor', () => {
  it('asks before publishing and publishes after "да"', async () => {
    const { context, session, say } = fakeEditor();
    expect((await say('публикувай')).text).toBe(
      'Да публикувам ли „Римският стадион“? Кажете „да“ или „не“.',
    );
    expect(session.pending).toBe('publish');
    expect(context.publish).not.toHaveBeenCalled();
    expect((await say('да')).text).toBe('Публикувано: „Римският стадион“.');
    expect(context.publish).toHaveBeenCalledOnce();
    expect(session.pending).toBeNull();
  });

  it('does not publish after "не", nor after another command', async () => {
    const { context, say } = fakeEditor();
    await say('публикувай');
    expect((await say('не')).text).toBe('Добре, не публикувам.');
    await say('публикувай');
    expect((await say('удебели')).text).toBe('Удебелено.');
    expect((await say('да')).text).toBe('Няма въпрос, на който да отговоря.');
    expect(context.publish).not.toHaveBeenCalled();
  });

  it('opens the first picture without a description instead of asking to publish', async () => {
    const publish = vi.fn(async () => '1 снимка няма описание. Добавете го, преди да публикувате.');
    const { session, say } = fakeEditor({ missingDescriptions: () => 1, publish });
    expect((await say('публикувай')).text).toMatch(/^1 снимка няма описание/);
    expect(publish).toHaveBeenCalledOnce();
    expect(session.pending).toBeNull();
  });

  it('formats the text and says whether the style went on or off', async () => {
    const format = vi.fn<PostVoiceContext['format']>(() => 'on');
    const { say } = fakeEditor({ format });
    expect((await say('заглавие')).text).toBe('Направих го заглавие.');
    expect(format).toHaveBeenLastCalledWith('heading');
    expect((await say('номериран списък')).text).toBe('Направих го номериран списък.');
    format.mockReturnValueOnce('off');
    expect((await say('курсив')).text).toBe('Махнах курсива.');
    format.mockReturnValueOnce(false);
    expect((await say('цитат')).text).toBe(
      'Тук това не може да се направи. Сложете курсора в текста.',
    );
  });

  it('undoes, redoes, and says when there is nothing to', async () => {
    const history = vi.fn<PostVoiceContext['history']>(() => true);
    const { say } = fakeEditor({ history });
    expect((await say('отмени')).text).toBe('Отменено.');
    history.mockReturnValueOnce(false);
    expect((await say('повтори')).text).toBe('Няма какво да повторя.');
    expect(history).toHaveBeenLastCalledWith('redo');
  });

  it('starts dictation only after listening ends, and says nothing aloud into it', async () => {
    const { context, say } = fakeEditor();
    const reply = await say('диктувай');
    expect(reply).toMatchObject({ announce: false, speak: false });
    expect(context.dictate).not.toHaveBeenCalled();
    reply.after?.();
    expect(context.dictate).toHaveBeenCalledOnce();
  });

  it('adds a picture: opens the dialog, suggests a description and puts it in', async () => {
    let dialog: 'image' | null = null;
    const { context, say } = fakeEditor({
      dialog: () => dialog,
      openPicture: vi.fn(() => {
        dialog = 'image';
      }),
    });
    expect((await say('предложи описание')).text).toBe(
      'Първо кажете „добави снимка“ и изберете снимка.',
    );
    expect((await say('добави снимка')).text).toMatch(/^Отворих прозореца за снимка/);
    expect(context.openPicture).toHaveBeenCalledOnce();
    expect((await say('предложи описание')).text).toBe(
      'Предложено описание: Стадионът. Проверете го.',
    );
    expect((await say('запази')).text).toBe(
      'Първо завършете или затворете прозореца – кажете „затвори“.',
    );
    expect((await say('сложи снимката')).text).toBe('Снимката е сложена с описание „Стадионът“.');
    expect((await say('помощ')).text).toMatch(/^В този прозорец можете да кажете/);
    expect((await say('затвори')).text).toBe('Затворено.');
    expect(context.closeDialog).toHaveBeenCalledOnce();
  });

  it('saves, opens the preview, helps, and says what it did not understand', async () => {
    const { context, say } = fakeEditor({ save: vi.fn(async () => false) });
    expect((await say('запази')).text).toBe('Не е записано.');
    expect((await say('преглед')).text).toMatch(/^Отворих прегледа/);
    expect(context.preview).toHaveBeenCalledOnce();
    expect((await say('помощ')).text).toMatch(/^Можете да кажете: „диктувай“/);
    expect((await say('какво е времето')).text).toBe(
      'Не разбрах „какво е времето“. Кажете „помощ“, за да чуете командите.',
    );
  });
});
