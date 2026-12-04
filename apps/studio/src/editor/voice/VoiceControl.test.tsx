import { announce } from '@ssb/a11y';
import { parsePoints } from '@ssb/paint';
import { findBlock } from '@ssb/schema';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  FakeRecognition,
  installFakeRecognition,
  removeFakeRecognition,
} from '../../test/fakeRecognition';
import { usePaintBridge } from '../../paint/drawings/paintBridge';
import { PaintEngine } from '../../paint/PaintEngine';
import { installFakeCanvas } from '../../test/fakeCanvas';
import { loginAsDemo, renderApp } from '../../test/renderApp';
import { useEditorStore } from '../editorStore';
import { blockVocabulary } from './VoiceControl';
import { useVoiceStore } from './voiceStore';
import { useAssistantStore } from '../assistant/assistantStore';

const latest = () => FakeRecognition.latest();
const liveText = () => document.getElementById('ssb-live-polite')?.textContent ?? '';

async function openEditor() {
  loginAsDemo();
  const result = renderApp('/p/demo-blog/edit?mode=blocks');
  await screen.findByRole('heading', { level: 1, name: 'Моят блог' });
  // The voice is in the settings, one of the sections beside the site.
  await result.user.click(screen.getByRole('button', { name: 'Настройки' }));
  return result;
}

describe('voice control in the editor', () => {
  it('sends the exact spoken words as a snail chat prompt instead of a fuzzy block command', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Попитай асистента' }));
    await user.click(screen.getByRole('button', { name: 'Разговор на живо' }));
    act(() => latest().hear('Смени цвета на хедъра на синьо'));
    await waitFor(() =>
      expect(
        useAssistantStore
          .getState()
          .chat?.messages.some(
            (message) =>
              message.role === 'user' &&
              message.parts.some(
                (part) => part.type === 'text' && part.text === 'Смени цвета на хедъра на синьо',
              ),
          ),
      ).toBe(true),
    );
    expect(useVoiceStore.getState().heard).toBe('Смени цвета на хедъра на синьо');
  });

  it('pauses hands-free recognition during a spoken reply and ignores microphone echoes', async () => {
    await openEditor();
    act(() => useVoiceStore.getState().controls?.setHandsFree(true));
    const first = latest();
    act(() => useVoiceStore.setState({ speaking: true }));
    expect(first.abort).toHaveBeenCalled();
    act(() => first.hear('добави заглавие'));
    expect(useVoiceStore.getState().heard).toBeNull();
    act(() => useVoiceStore.setState({ speaking: false }));
    expect(latest()).not.toBe(first);
    expect(latest().continuous).toBe(true);
  });

  it('listens again after a spoken reply without announcing it over the answer', async () => {
    await openEditor();
    act(() => useVoiceStore.getState().controls?.setHandsFree(true));
    await waitFor(() => expect(liveText()).toBe('Слушам…'));
    act(() => useVoiceStore.setState({ speaking: true }));
    act(() => announce('Готово: „Куче“ е нарисувана в средата.'));
    await waitFor(() => expect(liveText()).toBe('Готово: „Куче“ е нарисувана в средата.'));
    const before = latest();
    act(() => useVoiceStore.setState({ speaking: false }));
    // The microphone is back, but the answer stays what the screen reader reads.
    expect(latest()).not.toBe(before);
    expect(useVoiceStore.getState().listening).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(liveText()).toBe('Готово: „Куче“ е нарисувана в средата.');
  });
  beforeEach(() => {
    installFakeRecognition();
    // Spoken answers need a system voice; the tests check the screen reader announcements.
    useVoiceStore.setState({ speakBack: false });
  });
  afterEach(removeFakeRecognition);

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
    await waitFor(() => expect(latest()).not.toBe(first));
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

  it('gives words that are no command to the assistant and opens its chat', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    act(() => latest().hear('напиши стихотворение за морето'));
    expect(await screen.findByRole('region', { name: 'Асистент' })).toBeInTheDocument();
    // The chat is in place of the sections, its button with them.
    expect(screen.getByRole('button', { name: 'Попитай асистента', hidden: true })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const log = screen.getByRole('log', { name: 'Разговор с асистента' });
    expect(await within(log).findByText('напиши стихотворение за морето')).toBeInTheDocument();
  });
});

describe('voice and the drawings on the painting', () => {
  beforeEach(() => {
    installFakeRecognition();
  });
  afterEach(removeFakeRecognition);

  it('moves a drawing it names, before the commands of the editor could take the words', async () => {
    const uninstall = installFakeCanvas();
    const engine = new PaintEngine(
      1000,
      600,
      'transparent',
      {
        tool: 'brush',
        brush: 'brush',
        line: 'straight',
        shape: 'rect',
        filled: false,
        paint: { color: '#2a2522', size: 8, opacity: 1 },
        symmetry: false,
        font: 'serif',
      },
      {
        change: (state) => usePaintBridge.getState().setDrawings(state.drawings),
        pick: () => undefined,
        askText: () => undefined,
        floating: () => undefined,
      },
    );
    try {
      engine.addDrawing({
        id: 'r1',
        name: 'Ракета',
        style: { kind: 'outline' },
        box: { x: 400, y: 100, width: 200, height: 200 },
        rotation: 0,
        strokes: [{ points: parsePoints('10,10 90,90'), brush: 'pen', color: '#2a2522', width: 2 }],
      });
      const { user } = await openEditor();
      act(() => usePaintBridge.getState().connect(engine, () => undefined));
      const heading = useEditorStore.getState().page!.root.children[0]!;
      await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
      act(() => latest().hear('направи ракетата по-голяма'));
      await waitFor(() => expect(engine.drawings[0]!.box.width).toBe(260));
      // The page's blocks are left as they were.
      expect(useEditorStore.getState().page!.root.children[0]).toEqual(heading);
      await waitFor(() => expect(useVoiceStore.getState().reply).toBe('Готово – вижте рисунката.'));

      await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
      act(() => latest().hear('премести ракетата наляво'));
      await waitFor(() => expect(engine.drawings[0]!.box.x).toBe(290));
    } finally {
      act(() => usePaintBridge.getState().disconnect(engine));
      uninstall();
    }
  });

  it('asks the assistant to draw', async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole('button', { name: 'Гласова команда' }));
    act(() => latest().hear('нарисувай слънце'));
    await waitFor(() =>
      expect(useVoiceStore.getState().reply).toBe('Помолих асистента да нарисува това.'),
    );
    const log = screen.getByRole('log', { name: 'Разговор с асистента' });
    expect(await within(log).findByText('нарисувай слънце')).toBeInTheDocument();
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
