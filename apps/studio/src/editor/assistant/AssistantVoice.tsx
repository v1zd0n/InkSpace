import { Mic, MicOff } from 'lucide-react';
import { useEffect } from 'react';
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
  useEffect(
    () => () => {
      const voice = useVoiceStore.getState();
      if (voice.handsFree) voice.controls?.stop();
      stopAssistantSpeech();
    },
    [],
  );
  return (
    <>
      <div className="assistant-voice">
        <button
          type="button"
          className="button button--small"
          disabled={!supported || !controls}
          aria-pressed={handsFree}
          onClick={() => {
            if (handsFree) {
              controls?.stop();
              stopAssistantSpeech();
            } else {
              setSpeakBack(true);
              controls?.setHandsFree(true);
            }
          }}
        >
          {handsFree ? (
            <MicOff className="icon" aria-hidden="true" />
          ) : (
            <Mic className="icon" aria-hidden="true" />
          )}
          {t(`editor.assistant.voice.${handsFree ? 'stop' : 'handsFree'}`)}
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
              (listening && !heard ? t('editor.voice.listening') : '') ||
              (heard
                ? t('editor.assistant.voice.heard', { text: heard })
                : t('editor.assistant.voice.hint'))}
      </p>
    </>
  );
}
