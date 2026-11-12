import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useVoiceStore } from '../voice/voiceStore';
import { readAssistantReply, stopAssistantSpeech } from './assistantSpeech';

/** Voices belong to the browser/device; their stable URI is remembered in this browser. */
export function AssistantSpeechSettings() {
  const { t, i18n } = useTranslation();
  const { voiceURI, speakBack, setVoiceURI, setSpeakBack, speaking } = useVoiceStore();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const id = useId();
  useEffect(() => {
    const synthesis = window.speechSynthesis;
    if (!synthesis) return;
    const update = () => setVoices(synthesis.getVoices());
    update();
    synthesis.addEventListener?.('voiceschanged', update);
    return () => synthesis.removeEventListener?.('voiceschanged', update);
  }, []);
  return (
    <fieldset className="editor-prefs__group">
      <legend className="editor-prefs__legend">{t('editor.assistant.speech.title')}</legend>
      <label className="field__label">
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
      <label htmlFor={id} className="field__label">
        {t('editor.assistant.speech.voice')}
      </label>
      <select
        id={id}
        className="field__input"
        value={voiceURI}
        onChange={(event) => {
          stopAssistantSpeech();
          setVoiceURI(event.target.value);
        }}
      >
        <option value="">{t('editor.assistant.speech.automatic')}</option>
        {voiceURI && !voices.some((voice) => voice.voiceURI === voiceURI) && (
          <option value={voiceURI}>{t('editor.assistant.speech.unavailable')}</option>
        )}
        {voices.map((voice) => (
          <option key={voice.voiceURI} value={voice.voiceURI}>
            {voice.name} ({voice.lang})
          </option>
        ))}
      </select>
      <p className="editor-prefs__hint">
        {t(voices.length ? 'editor.assistant.speech.hint' : 'editor.assistant.speech.noVoices')}
      </p>
      <button
        type="button"
        className="button button--small"
        disabled={!voices.length}
        onClick={() =>
          speaking
            ? stopAssistantSpeech()
            : readAssistantReply(t('editor.assistant.speech.sample'), i18n.language)
        }
      >
        {t(speaking ? 'editor.assistant.speech.stop' : 'editor.assistant.speech.preview')}
      </button>
    </fieldset>
  );
}
