import { Mic, MicOff, Settings2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useVoiceStore } from '../voice/voiceStore';
import { unlockSnailAudio } from '../voice/elevenSpeech';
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
  const transcript = problem
    ? t(`editor.voice.errors.${problem}`)
    : interim ||
      (listening && !heard ? t('editor.voice.listening') : '') ||
      (heard ? t('editor.assistant.voice.heard', { text: heard }) : '');
  const voiceLabel = t(`editor.assistant.voice.${handsFree ? 'stop' : 'handsFree'}`);
  const settingsLabel = t('editor.assistant.voice.settings');

  return (
    <div className="assistant-voice">
      <div className="assistant-voice__bar">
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
              unlockSnailAudio();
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
          {voiceLabel}
        </button>
        <details className="assistant-voice__settings">
          <summary className="assistant-voice__toggle" title={settingsLabel}>
            <Settings2 className="icon" aria-hidden="true" />
            <span className="visually-hidden">{settingsLabel}</span>
          </summary>
          <div className="assistant-voice__preferences">
            <label className="assistant-voice__option">
              <input
                type="checkbox"
                checked={speakBack}
                onChange={(event) => {
                  setSpeakBack(event.target.checked);
                  if (!event.target.checked) stopAssistantSpeech();
                }}
              />
              {t('editor.assistant.speech.enabled')}
            </label>
            <p>{t(`editor.assistant.voice.${supported ? 'hint' : 'unsupported'}`)}</p>
            {speechProblem && <p>{t('editor.assistant.speech.noLanguageVoice')}</p>}
          </div>
        </details>
        {speaking && (
          <button
            type="button"
            className="button button--ghost button--small"
            onClick={stopAssistantSpeech}
          >
            {t('editor.assistant.speech.stop')}
          </button>
        )}
      </div>
      <p className="assistant-voice__transcript" role="status">
        {transcript}
        {speakBack && speechProblem && (
          <span className="assistant-voice__problem">
            {t('editor.assistant.voice.replyUnavailable')}
          </span>
        )}
      </p>
    </div>
  );
}
