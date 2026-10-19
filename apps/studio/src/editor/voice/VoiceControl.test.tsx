import { findBlock } from '@ssb/schema';
import type { RecognitionLike, RecognitionResultEvent } from '@ssb/voice';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { loginAsDemo, renderApp } from '../../test/renderApp';
import { useEditorStore } from '../editorStore';
import { blockVocabulary } from './VoiceControl';
import { useVoiceStore } from './voiceStore';

/** The browser's speech recognition, driven by the test. */
class FakeRecognition implements RecognitionLike {
  static all: FakeRecognition[] = [];
  lang = '';
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((event: RecognitionResultEvent) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn(() => this.onend?.());
  abort = vi.fn();
  constructor() {
    FakeRecognition.all.push(this);
  }
  /** Someone said `texts` (the recognizer's guesses) and the phrase ended. */
  hear(...texts: string[]) {
    this.onresult?.({
      resultIndex: 0,
      results: [
        Object.assign(
          texts.map((transcript) => ({ transcript })),
          { isFinal: true },
        ),
      ],
    });
    if (!this.continuous) this.onend?.();
  }
}

const latest = () => FakeRecognition.all.at(-1)!;
const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

async function openEditor() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/edit');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  return result;
}

describe('voice control in the editor', () => {
  beforeEach(() => {
    FakeRecognition.all = [];
    (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition =
      FakeRecognition;
    // Spoken answers need a system voice; the tests check the screen reader announcements.
    useVoiceStore.setState({ speakBack: false });
  });
  afterEach(() => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  });

  it('listens after a press of the voice button and carries out what it hears', async () => {
    const { user } = await openEditor();
    act(() => useEditorStore.getState().selectBlock('hero-title'));
    const button = await screen.findByRole('button', { name: 'Гласова команда' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Alt+M');

    await user.click(button);
    expect(latest()).toMatchObject({ lang: 'bg-BG', continuous: false, maxAlternatives: 3 });
    expect(latest().start).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Слушам – кажете команда' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    act(() => latest().hear('да бави заглафие', 'добави заглафие'));
    await waitFor(() => expect(liveText()).toMatch(/^Добавен: Заглавие/));
    const hero = findBlock(useEditorStore.getState().page!, 'hero')!.block;
    expect(hero.children[1]?.type).toBe('heading');
    expect(screen.getByRole('button', { name: 'Гласова команда' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('talks while Alt+M is held', async () => {
    await openEditor();
    act(() => {
      fireEvent.keyDown(window, { code: 'KeyM', key: 'm', altKey: true });
    });
    const recognition = latest();
    expect(recognition.start).toHaveBeenCalled();
    act(() => recognition.hear('опиши страницата'));
    await waitFor(() => expect(liveText()).toMatch(/^Страницата „Блогът на Мария“ има 3 части/));
    act(() => {
      fireEvent.keyUp(window, { code: 'KeyM', key: 'm', altKey: true });
    });
  });

  it('runs typed commands in the Voice tab, also where speech does not work', async () => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    const { user } = await openEditor();
    expect(screen.queryByRole('button', { name: 'Гласова команда' })).toBeNull();
    await user.click(screen.getByRole('tab', { name: 'Глас' }));
    expect(screen.getByText(/Този браузър не разпознава говор/)).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Слушай постоянно (без ръце)' })).toBeNull();

    await user.type(screen.getByRole('textbox', { name: 'Напишете команда' }), 'първи блок{Enter}');
    expect(useEditorStore.getState().selectedBlockId).toBe('hero');
    expect(screen.getByText('Чух: „първи блок“')).toBeInTheDocument();
    const commands = screen.getByRole('table', { name: 'Гласови команди и какво правят' });
    expect(within(commands).getAllByRole('row').length).toBeGreaterThan(20);
  });

  it('listens all the time in hands-free mode until asked to stop', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('tab', { name: 'Глас' }));
    await user.click(screen.getByRole('switch', { name: 'Слушай постоянно (без ръце)' }));
    const first = latest();
    expect(first.continuous).toBe(true);
    // The browser ends a long session; hands-free starts listening again.
    act(() => first.onend?.());
    expect(latest()).not.toBe(first);
    expect(latest().start).toHaveBeenCalled();

    act(() => latest().hear('спри да слушаш'));
    await waitFor(() => expect(liveText()).toBe('Спрях да слушам.'));
    expect(screen.getByRole('switch', { name: 'Слушай постоянно (без ръце)' })).not.toBeChecked();
  });

  it('says when the microphone is not allowed', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    await waitFor(() => expect(FakeRecognition.all.length).toBeGreaterThan(0));
    act(() => latest().onerror?.({ error: 'not-allowed' }));
    await waitFor(() =>
      expect(liveText()).toBe(
        'Нямам достъп до микрофона. Разрешете го от иконата до адреса на страницата.',
      ),
    );
  });

  it('gives words that are no command to the assistant and opens its tab', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    act(() => latest().hear('напиши стихотворение за морето'));
    expect(
      await screen.findByRole('tab', { name: 'Асистент', selected: true }),
    ).toBeInTheDocument();
    const log = screen.getByRole('log', { name: 'Разговор с асистента' });
    expect(await within(log).findByText('напиши стихотворение за морето')).toBeInTheDocument();
  });
});

describe('blockVocabulary', () => {
  it('knows the words of the grammar and the names of every block definition', () => {
    const vocabulary = blockVocabulary();
    const heading = vocabulary.find((entry) => entry.value === 'heading')!;
    expect(heading.words.bg).toEqual(expect.arrayContaining(['заглавие', 'надпис']));
    expect(vocabulary.some((entry) => entry.value === 'page')).toBe(false);
    expect(vocabulary.find((entry) => entry.value === 'contact-form')!.words.bg).toContain(
      'форма за контакт',
    );
  });
});
