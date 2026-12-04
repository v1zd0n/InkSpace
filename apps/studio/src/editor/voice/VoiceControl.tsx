import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import {
  blockWords,
  commandIds,
  createListener,
  type Listener,
  parseCommand,
  speak,
  speechRecognitionSupported,
  type VoiceLanguage,
  type VocabularyEntry,
} from '@ssb/voice';
import { Mic, MicOff } from 'lucide-react';
import {
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import {
  applyDrawingChange,
  drawFromLibrary,
  finishDrawing,
} from '../../paint/drawings/drawingConductor';
import { HelpLink } from '../../help/HelpLink';
import { asksToDraw, drawingChangeFromWords } from '../../paint/drawings/drawingWords';
import { usePaintBridge } from '../../paint/drawings/paintBridge';
import { runPaintVoice } from '../../paint/voice/paintVoice';
import { useAssistantStore } from '../assistant/assistantStore';
import { readAssistantReply, stopAssistantSpeech } from '../assistant/assistantSpeech';
import { usePublish } from '../publish/usePublish';
import { autosaver, useSaveStatus } from '../save/autosave';
import { runVoiceCommand, type VoiceContext, type VoiceSession } from './voiceCommands';
import { holdDelay, type VoiceProblem, useVoiceStore } from './voiceStore';
import { DrawnIcon } from '../../art/DrawnIcon';
import { cloudSpeechAvailable, createCloudListener } from './cloudSpeech';

/** The block words of the grammar plus the names of every block definition in the registry. */
export function blockVocabulary(): VocabularyEntry[] {
  const known = new Map(blockWords.map((entry) => [entry.value, entry]));
  for (const definition of registry.all()) {
    if (definition.type === 'page' || definition.type === 'column') continue;
    const entry = known.get(definition.type);
    const words = {
      bg: [...(entry?.words.bg ?? []), definition.labels.bg.name.toLocaleLowerCase('bg')],
      en: [...(entry?.words.en ?? []), definition.labels.en.name.toLocaleLowerCase('en')],
    };
    known.set(definition.type, {
      value: definition.type,
      words: { bg: [...new Set(words.bg)], en: [...new Set(words.en)] },
    });
  }
  return [...known.values()];
}

const problemOf = (code: string): VoiceProblem =>
  code === 'not-allowed' || code === 'service-not-allowed'
    ? 'not-allowed'
    : code === 'no-speech' || code === 'network'
      ? code
      : 'other';

/**
 * Voice control of the editor (A20): listens through the browser, finds the command with
 * @ssb/voice, carries it out with voiceCommands and says the result – to screen readers always,
 * aloud when "Отговаряй с глас" is on. Holding Alt+M anywhere in the editor talks too.
 */
export function VoiceController({ projectId }: { projectId: string }) {
  const { t, i18n } = useTranslation();
  const { publish } = usePublish(projectId);

  useEffect(() => {
    const language: VoiceLanguage = i18n.language === 'en' ? 'en' : 'bg';
    const vocabulary = { block: blockVocabulary() };
    const session: VoiceSession = { pending: null };
    let listener: Listener | null = null;
    let handsFree = false;
    let altPressedAt = 0;
    let generation = 0;
    let restarting: ReturnType<typeof setTimeout> | undefined;
    let tryingCloud = false;
    const set = useVoiceStore.setState;

    const context: VoiceContext = {
      t,
      language,
      publish,
      save: async () => {
        await autosaver.flush();
        return useSaveStatus.getState().status;
      },
      stopListening: () => controls.setHandsFree(false),
      askAssistant: (text) => {
        if (!navigator.onLine && !useAssistantStore.getState().localReady) return false;
        useAssistantStore.getState().ask(text);
        useAssistantStore.getState().setOpen(true);
        return true;
      },
    };

    /** What the voice answers, shown, said and spoken. */
    const answer = (text: string, aloud: boolean) => {
      set({ reply: text });
      if (aloud) announce(text);
      const voice = useVoiceStore.getState();
      if (!voice.speakBack) return;
      if (handsFree && useAssistantStore.getState().open) readAssistantReply(text, language);
      else if (!handsFree) speak(text, { language, voiceURI: voice.voiceURI });
    };

    /**
     * Words about the drawings on the painting, read before the editor's grammar (which would
     * take "по-голяма" for the text of a block): a change of a drawing is made here, offline and
     * at once; a request to draw goes to the assistant.
     */
    const handleDrawing = async (alternatives: string[]): Promise<boolean> => {
      const drawings = usePaintBridge.getState().drawings;
      for (const words of alternatives) {
        if (usePaintBridge.getState().drawingInProgress) break;
        const change = drawingChangeFromWords(words, drawings);
        if (!change) continue;
        if (
          (change.change === 'recolor' || change.change === 'restyle') &&
          drawings.some((drawing) => drawing.image)
        ) {
          set({ heard: words, interim: '', problem: null });
          context.askAssistant(words);
          answer(t('editor.voice.askingToDraw'), true);
          return true;
        }
        set({ heard: words, interim: '', problem: null });
        // The change says itself (where the drawing is now); the panel shows that it was done.
        const done = await applyDrawingChange(change);
        answer(t(done ? 'editor.voice.drawingChanged' : 'editor.voice.noDrawing'), !done);
        return true;
      }
      const draw = alternatives.find(asksToDraw);
      if (!draw) return false;
      set({ heard: draw, interim: '', problem: null });
      if (context.askAssistant(draw)) answer(t('editor.voice.askingToDraw'), true);
      // Offline the library draws what it knows (and says so when it is done).
      else if (await drawFromLibrary(draw, language)) answer(t('editor.voice.drawnOffline'), false);
      else answer(t('editor.voice.cannotDrawOffline'), true);
      return true;
    };

    const handlePhrase = async (alternatives: string[]) => {
      if (useVoiceStore.getState().speaking) return;
      // Speech from the open snail chat is the exact same prompt as typed text. Do not let
      // fuzzy command matching silently turn a named header into the selected painting.
      if (useAssistantStore.getState().open) {
        const heard = alternatives[0]?.trim() ?? '';
        if (!heard) return;
        set({ heard, interim: '', problem: null });
        const command = parseCommand(alternatives, { language, vocabulary });
        if (
          command &&
          ['undo', 'redo', 'save', 'publish', 'confirm', 'cancel', 'stopListening'].includes(
            command.command,
          )
        ) {
          const reply = await runVoiceCommand(command, heard, session, context);
          answer(reply.text, reply.announce);
        } else {
          const answerQuestion = useAssistantStore.getState().answerQuestionByVoice;
          if (answerQuestion) answerQuestion(heard);
          else if (context.askAssistant(heard)) set({ reply: t('editor.assistant.voice.sent') });
        }
        return;
      }
      // In the paint mode a short command ("червено", "по-дебело", "пауза") changes the
      // brush at once, offline, instead of going to the assistant.
      if (runPaintVoice(alternatives)) return;
      if (await handleDrawing(alternatives)) return;
      const parsed = parseCommand(alternatives, { language, vocabulary });
      const heard = parsed?.heard ?? alternatives[0] ?? '';
      set({ heard, interim: '', problem: null });
      // In paint mode, "add a red hat to the cat" must reach the artist instead of being
      // misread as a website block command. Global undo/stop/save/describe still use the grammar.
      const globalCommand =
        parsed &&
        [
          'undo',
          'redo',
          'stopListening',
          'save',
          'describePage',
          'describeDetailed',
          'describeSelected',
          'publish',
          'confirm',
          'cancel',
          'help',
        ].includes(parsed.command);
      if (parsed?.command === 'undo' && usePaintBridge.getState().drawingInProgress)
        finishDrawing();
      if (usePaintBridge.getState().engine && !globalCommand && context.askAssistant(heard)) {
        answer(t('editor.voice.askingToDraw'), true);
        return;
      }
      const reply = await runVoiceCommand(parsed, heard, session, context);
      set({ reply: reply.text });
      if (reply.announce) announce(reply.text);
      if (useVoiceStore.getState().speakBack && !handsFree)
        speak(reply.text, { language, voiceURI: useVoiceStore.getState().voiceURI });
    };

    /**
     * Starts listening. `quiet` for the restarts of a hands-free conversation (after the
     * snail spoke, or when the browser ended a long session): saying "Слушам…" again would
     * replace the answer that was just announced, so screen readers would lose it.
     */
    const begin = (continuous: boolean, quiet = false) => {
      if (useVoiceStore.getState().speaking) return;
      clearTimeout(restarting);
      const current = ++generation;
      listener?.abort();
      const cloud = continuous && useVoiceStore.getState().cloudConversation;
      const listenWith = cloud ? createCloudListener : createListener;
      listener = listenWith({
        language,
        continuous,
        onInterim: (interim) => {
          if (current === generation) set({ interim });
        },
        onPhrase: (alternatives) => {
          if (current === generation) void handlePhrase(alternatives);
        },
        onError: (code) => {
          if (current !== generation) return;
          const problem = problemOf(code);
          if (problem === 'network' && handsFree && !cloud && useAssistantStore.getState().open) {
            startCloud();
            return;
          }
          if (problem !== 'no-speech') {
            controls.stop();
          }
          set({ problem, interim: '' });
          announce(t(`editor.voice.errors.${problem}`));
        },
        onEnd: () => {
          if (current !== generation) return;
          // Browsers end a long listening session by themselves; hands-free starts it again.
          set({ listening: false, interim: '' });
          if (handsFree && !useVoiceStore.getState().speaking)
            restarting = setTimeout(() => begin(true, true), 250);
        },
      });
      if (!listener) return;
      set({ listening: true, problem: null });
      listener.start();
      if (!quiet) announce(t('editor.voice.listening'));
    };

    const startCloud = () => {
      clearTimeout(restarting);
      const current = ++generation;
      tryingCloud = true;
      listener?.abort();
      set({ listening: false, interim: '' });
      void cloudSpeechAvailable().then((cloud) => {
        if (!handsFree || current !== generation) return;
        tryingCloud = false;
        if (!cloud) {
          controls.stop();
          set({ problem: 'network' });
          announce(t('editor.voice.errors.network'));
          return;
        }
        set({ cloudConversation: true });
        begin(true);
      });
    };

    const controls = {
      listen: () => {
        stopAssistantSpeech();
        begin(false);
      },
      stop: () => {
        handsFree = false;
        tryingCloud = false;
        generation++;
        clearTimeout(restarting);
        listener?.abort();
        set({ handsFree: false, listening: false, interim: '', cloudConversation: false });
      },
      setHandsFree: (on: boolean) => {
        if (!on) {
          controls.stop();
          return;
        }
        stopAssistantSpeech();
        handsFree = true;
        set({ handsFree: true, problem: null });
        if (speechRecognitionSupported()) begin(true);
        else startCloud();
      },
      runText: (text: string) => handlePhrase([text]),
    };

    // Hold Alt+M to talk; a quick press listens for one phrase. M by its place on the keyboard,
    // so it works with the Bulgarian layout too.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyM' || !event.altKey || event.repeat) return;
      event.preventDefault();
      altPressedAt = Date.now();
      controls.listen();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'KeyM' || altPressedAt === 0) return;
      if (Date.now() - altPressedAt >= holdDelay) listener?.stop();
      altPressedAt = 0;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    set({
      controls,
      supported: speechRecognitionSupported() || Boolean(navigator.mediaDevices?.getUserMedia),
    });
    const unsubscribeSpeech = useVoiceStore.subscribe((state, previous) => {
      if (state.speaking === previous.speaking || tryingCloud) return;
      if (state.speaking) {
        clearTimeout(restarting);
        generation++;
        listener?.abort();
        set({ listening: false, interim: '' });
      } else if (handsFree) begin(true, true);
    });
    return () => {
      unsubscribeSpeech();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      handsFree = false;
      generation++;
      clearTimeout(restarting);
      listener?.abort();
      stopAssistantSpeech();
      set({
        controls: null,
        listening: false,
        handsFree: false,
        interim: '',
        cloudConversation: false,
      });
    };
  }, [t, i18n.language, publish]);

  return null;
}

/**
 * The voice button in the top bar: a tap listens for one phrase, holding it (mouse, finger or
 * Space) talks until it is let go. Pressed while listening. Shown only where speech works.
 */
export function VoiceButton() {
  const { t } = useTranslation();
  const supported = useVoiceStore((state) => state.supported);
  const listening = useVoiceStore((state) => state.listening);
  const controls = useVoiceStore((state) => state.controls);
  const pressedAt = useRef(0);
  const handledByPress = useRef(false);

  if (!supported || !controls) return null;

  const press = () => {
    pressedAt.current = Date.now();
    if (!listening) controls.listen();
  };
  const release = () => {
    if (pressedAt.current && Date.now() - pressedAt.current >= holdDelay) controls.stop();
    pressedAt.current = 0;
  };

  return (
    <button
      type="button"
      className={`button button--icon voice-button${listening ? ' voice-button--listening' : ''}`}
      aria-pressed={listening}
      aria-keyshortcuts="Alt+M"
      title={t('editor.voice.shortcut')}
      onPointerDown={() => {
        // The click that follows the pointer's release is part of this press.
        handledByPress.current = true;
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={(event: ReactKeyboardEvent) => {
        if (event.key !== ' ' || event.repeat) return;
        event.preventDefault();
        press();
      }}
      onKeyUp={(event: ReactKeyboardEvent) => {
        if (event.key !== ' ') return;
        // Space would also click; the press already started listening.
        event.preventDefault();
        release();
      }}
      onClick={() => {
        // Enter and screen readers click without pressing.
        if (handledByPress.current) {
          handledByPress.current = false;
          return;
        }
        if (listening) controls.stop();
        else controls.listen();
      }}
    >
      {listening ? (
        <MicOff className="icon" aria-hidden="true" />
      ) : (
        <DrawnIcon name="editor-voice" icon={Mic} />
      )}
      <span className="visually-hidden">
        {listening ? t('editor.voice.buttonListening') : t('editor.voice.button')}
      </span>
    </button>
  );
}

/**
 * The Voice tab: what was heard and answered, hands-free and spoken answers, a field for typed
 * commands (also without a microphone) and the list of commands.
 */
export function VoicePanel() {
  const { t } = useTranslation();
  const inputId = useId();
  const voice = useVoiceStore();
  const [draft, setDraft] = useState('');
  const handsFreeId = useId();
  const speakId = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || !voice.controls) return;
    setDraft('');
    void voice.controls.runText(text);
  };

  return (
    <div className="voice-panel">
      <p className="voice-panel__intro">{t('editor.voice.intro')}</p>
      <p className="properties__help">
        <HelpLink article="voice" />
      </p>
      {!voice.supported && <p className="manage-note">{t('editor.voice.unsupported')}</p>}
      {voice.problem && (
        <p role="alert" className="manage-error">
          {t(`editor.voice.errors.${voice.problem}`)}
        </p>
      )}
      <div className="voice-panel__state">
        <p>
          <strong>{voice.listening ? t('editor.voice.listening') : t('editor.voice.ready')}</strong>
          {voice.interim && <span className="voice-panel__interim"> {voice.interim}</span>}
        </p>
        {voice.heard && <p>{t('editor.voice.heard', { text: voice.heard })}</p>}
        {voice.reply && <p className="voice-panel__reply">{voice.reply}</p>}
      </div>

      {voice.supported && (
        <div className="field__switch">
          <input
            id={handsFreeId}
            type="checkbox"
            role="switch"
            className="field__switch-input"
            checked={voice.handsFree}
            aria-describedby={`${handsFreeId}-help`}
            onChange={(event) => voice.controls?.setHandsFree(event.target.checked)}
          />
          <label htmlFor={handsFreeId} className="field__label">
            {t('editor.voice.handsFree')}
          </label>
        </div>
      )}
      {voice.supported && (
        <p id={`${handsFreeId}-help`} className="field__hint">
          {t('editor.voice.handsFreeHelp')}
        </p>
      )}
      <div className="field__switch">
        <input
          id={speakId}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={voice.speakBack}
          aria-describedby={`${speakId}-help`}
          onChange={(event) => voice.setSpeakBack(event.target.checked)}
        />
        <label htmlFor={speakId} className="field__label">
          {t('editor.voice.speakBack')}
        </label>
      </div>
      <p id={`${speakId}-help`} className="field__hint">
        {t('editor.voice.speakBackHelp')}
      </p>

      <form className="voice-panel__form" onSubmit={submit}>
        <label htmlFor={inputId} className="field__label">
          {t('editor.voice.typed')}
        </label>
        <p id={`${inputId}-hint`} className="field__hint">
          {t('editor.voice.typedHint')}
        </p>
        <div className="voice-panel__row">
          <input
            id={inputId}
            type="text"
            className="field__input"
            value={draft}
            autoComplete="off"
            aria-describedby={`${inputId}-hint`}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" className="button">
            {t('editor.voice.run')}
          </button>
        </div>
      </form>

      <details className="voice-panel__commands">
        <summary>{t('editor.voice.commandsTitle')}</summary>
        <table className="manage-table">
          <caption className="visually-hidden">{t('editor.voice.commandsCaption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('editor.voice.say')}</th>
              <th scope="col">{t('editor.voice.does')}</th>
            </tr>
          </thead>
          <tbody>
            {commandIds.map((id) => (
              <tr key={id}>
                <th scope="row">„{t(`editor.voice.commands.${id}.say`)}“</th>
                <td>{t(`editor.voice.commands.${id}.does`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
