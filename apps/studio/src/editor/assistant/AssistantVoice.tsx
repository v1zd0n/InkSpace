import { Mic, MicOff, Radio } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useVoiceStore } from '../voice/voiceStore';
import { stopAssistantSpeech } from './assistantSpeech';

/** Uses the editor's one listener: no second microphone session and the same voice commands. */
export function AssistantVoice() {
  const { t } = useTranslation();
  const {
    controls,
    supported,
    listening,
    handsFree,
    interim,
    heard,
    problem,
    speakBack,
    setSpeakBack,
    speaking,
    speechProblem,
  } = useVoiceStore();
  return (
    <>
      <div className="assistant-voice">
        <button
          type="button"
          className="button button--small"
          disabled={!supported || !controls}
          aria-pressed={listening}
          onClick={() => (listening ? controls?.stop() : controls?.listen())}
        >
          {listening ? (
            <MicOff className="icon" aria-hidden="true" />
          ) : (
            <Mic className="icon" aria-hidden="true" />
          )}
          {t(`editor.assistant.voice.${listening ? 'stop' : 'talk'}`)}
        </button>
        <button
          type="button"
          className="button button--small"
          disabled={!supported || !controls}
          aria-pressed={handsFree}
          onClick={() => controls?.setHandsFree(!handsFree)}
        >
          <Radio className="icon" aria-hidden="true" />
          {t('editor.assistant.voice.handsFree')}
        </button>
      </div>
      <label className="assistant-voice__option">
        <input
          type="checkbox"
          checked={speakBack}
          onChange={(event) => {
            setSpeakBack(event.target.checked);
            if (!event.target.checked) stopAssistantSpeech();
          }}
        />{' '}
        {t('editor.assistant.speech.enabled')}
      </label>
      {speaking && (
        <button type="button" className="button button--small" onClick={stopAssistantSpeech}>
          {t('editor.assistant.speech.stop')}
        </button>
      )}
      {speechProblem && <p role="status">{t('editor.assistant.speech.noLanguageVoice')}</p>}
      <p className="assistant-voice__transcript" role="status">
        {!supported
          ? t('editor.assistant.voice.unsupported')
          : problem
            ? t(`editor.voice.errors.${problem}`)
            : interim ||
              (heard
                ? t('editor.assistant.voice.heard', { text: heard })
                : t('editor.assistant.voice.hint'))}
      </p>
    </>
  );
}
