import type { Editor } from '@tiptap/react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useVoiceStore } from '../editor/voice/voiceStore';
import {
  FakeRecognition,
  installFakeRecognition,
  removeFakeRecognition,
} from '../test/fakeRecognition';
import { loginAsDemo, renderApp } from '../test/renderApp';

const politeText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';
const textOf = () =>
  (
    screen.getByRole('textbox', { name: 'Текст на публикацията' }) as HTMLElement & {
      editor: Editor;
    }
  ).editor;

async function openPost() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/blog/post-treasures');
  await screen.findByRole('textbox', { name: 'Текст на публикацията' });
  act(() => {
    textOf().commands.focus('end');
  });
  return result;
}

describe('the post editor by voice', () => {
  beforeEach(() => {
    installFakeRecognition();
    // Spoken answers need a system voice; the tests check the screen reader announcements.
    useVoiceStore.setState({ speakBack: false });
  });
  afterEach(removeFakeRecognition);

  it('dictates with the punctuation said aloud, and stops when asked', async () => {
    const { user } = await openPost();
    await user.click(screen.getByRole('button', { name: 'Диктувай' }));
    const recognition = FakeRecognition.latest();
    expect(recognition).toMatchObject({ lang: 'bg-BG', continuous: true });
    expect(screen.getByRole('button', { name: 'Спри диктовката' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('status')).toHaveTextContent(/^Слушам\. Кажете „запетая“/);

    act(() => recognition.hear('здравейте запетая аз съм мария точка'));
    expect(textOf().getText()).toBe(
      'Пет съкровища, които можете да видите отблизо. Здравейте, аз съм мария.',
    );
    await waitFor(() => expect(politeText()).toBe('Записах: Здравейте, аз съм мария.'));

    act(() => recognition.hear('нов абзац втори абзац'));
    expect(textOf().getHTML()).toMatch(/<\/p><p>Втори абзац<\/p>$/);

    act(() => recognition.hear('спри диктовката'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Диктувай' })).toHaveAttribute(
        'aria-pressed',
        'false',
      ),
    );
    expect(textOf().getText()).not.toMatch(/спри/);
    await waitFor(() => expect(politeText()).toBe('Диктовката спря.'));
  });

  it('says why dictation stopped when the microphone is not allowed', async () => {
    const { user } = await openPost();
    await user.click(screen.getByRole('button', { name: 'Диктувай' }));
    act(() => {
      const recognition = FakeRecognition.latest();
      recognition.onerror?.({ error: 'not-allowed' });
      recognition.onend?.();
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Нямам достъп до микрофона/);
    expect(FakeRecognition.all).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Диктувай' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('asks before publishing by voice and publishes after "да"', async () => {
    const { user } = await openPost();
    const button = screen.getByRole('button', { name: 'Гласова команда' });
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Alt+M');

    await user.click(button);
    expect(FakeRecognition.latest()).toMatchObject({ lang: 'bg-BG', continuous: false });
    act(() => FakeRecognition.latest().hear('публикувай'));
    await waitFor(() =>
      expect(politeText()).toBe('Да публикувам ли „Тракийски съкровища“? Кажете „да“ или „не“.'),
    );
    expect(
      screen.getByText(/^Чух „публикувай“\. Да публикувам ли „Тракийски съкровища“\?/),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    act(() => FakeRecognition.latest().hear('да'));
    await waitFor(() => expect(politeText()).toBe('Публикувано: „Тракийски съкровища“.'));
    expect(screen.getByText(/^Публикувана на /)).toBeInTheDocument();
  });

  it('formats and undoes by voice while Alt+M is held', async () => {
    await openPost();
    act(() => {
      fireEvent.keyDown(window, { code: 'KeyM', key: 'm', altKey: true });
    });
    act(() => FakeRecognition.latest().hear('заглавие'));
    await waitFor(() => expect(politeText()).toBe('Направих го заглавие.'));
    expect(textOf().getHTML()).toMatch(/^<h2>Пет съкровища/);
    act(() => {
      fireEvent.keyUp(window, { code: 'KeyM', key: 'm', altKey: true });
    });

    act(() => {
      fireEvent.keyDown(window, { code: 'KeyM', key: 'm', altKey: true });
    });
    act(() => FakeRecognition.latest().hear('отмени'));
    await waitFor(() => expect(politeText()).toBe('Отменено.'));
    expect(textOf().getHTML()).toMatch(/^<p>Пет съкровища/);
  });

  it('starts dictation by voice once the command has been heard', async () => {
    const { user } = await openPost();
    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    const command = FakeRecognition.latest();
    act(() => command.hear('диктувай'));
    await waitFor(() => expect(FakeRecognition.all).toHaveLength(2));
    expect(FakeRecognition.latest()).toMatchObject({ continuous: true });
    expect(FakeRecognition.latest().start).toHaveBeenCalled();
    await waitFor(() => expect(politeText()).toMatch(/^Диктовката започна/));

    // A command while dictating: dictation makes way for it.
    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    expect(FakeRecognition.all[1]!.stop).toHaveBeenCalled();
    expect(FakeRecognition.latest()).toMatchObject({ continuous: false });
  });

  it('opens the picture window by voice and closes it', async () => {
    const { user } = await openPost();
    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    act(() => FakeRecognition.latest().hear('добави снимка'));
    expect(
      await screen.findByRole('dialog', { name: 'Снимка в публикацията' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(politeText()).toMatch(/^Отворих прозореца за снимка/));

    act(() => {
      fireEvent.keyDown(window, { code: 'KeyM', key: 'm', altKey: true });
    });
    act(() => FakeRecognition.latest().hear('предложи описание'));
    await waitFor(() => expect(politeText()).toBe('Първо изберете снимка.'));
    act(() => {
      fireEvent.keyUp(window, { code: 'KeyM', key: 'm', altKey: true });
      fireEvent.keyDown(window, { code: 'KeyM', key: 'm', altKey: true });
    });
    act(() => FakeRecognition.latest().hear('затвори'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(politeText()).toBe('Затворено.'));
  });
});
