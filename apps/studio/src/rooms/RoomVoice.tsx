import { Mic, MicOff, PhoneOff } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useRoom } from './roomSession';
import { useVoice } from './voice';

/**
 * The voice chat of the room: joining with the microphone, muting it (a toggle button), leaving,
 * how loud each person is, and live captions – what is said written down, mine shown to the
 * others (and kept in the chat when a phrase ends), theirs here as they speak.
 */
export function RoomVoice() {
  const { t } = useTranslation();
  const members = useRoom((state) => state.room?.members ?? []);
  const captions = useRoom((state) => state.captions);
  const microphone = useVoice((state) => state.microphone);
  const muted = useVoice((state) => state.muted);
  const problem = useVoice((state) => state.problem);
  const voices = useVoice((state) => state.voices);
  const volumes = useVoice((state) => state.volumes);
  const speaking = useVoice((state) => state.speaking);
  const captionsOn = useVoice((state) => state.captions);
  const { join, setMuted, leave, setVolume, setCaptions } = useVoice.getState();
  const id = useId();
  const name = (person: string) =>
    members.find((member) => member.id === person)?.displayName ?? t('rooms.someone');
  const heard = Object.keys(voices);
  const lines = Object.entries(captions);

  return (
    <section className="together-section together-voice" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('rooms.voice.title')}</h3>
      {microphone ? (
        <div className="together-voice__buttons">
          <button
            type="button"
            className="button"
            aria-pressed={muted}
            onClick={() => setMuted(!muted)}
          >
            {muted ? (
              <MicOff className="icon" aria-hidden="true" />
            ) : (
              <Mic className="icon" aria-hidden="true" />
            )}
            {t('rooms.voice.mute')}
          </button>
          <button type="button" className="button button--ghost" onClick={leave}>
            <PhoneOff className="icon" aria-hidden="true" />
            {t('rooms.voice.leave')}
          </button>
        </div>
      ) : (
        <button type="button" className="button button--primary" onClick={() => void join()}>
          <Mic className="icon" aria-hidden="true" />
          {t('rooms.voice.join')}
        </button>
      )}
      {problem && (
        <p role="alert" className="form-alert">
          {t(`rooms.voice.problems.${problem}`)}
        </p>
      )}

      {heard.length > 0 && (
        <ul className="together-voice__people">
          {heard.map((person) => (
            <li key={person} className="together-voice__person">
              <label htmlFor={`${id}-${person}`}>
                {t('rooms.voice.volume', { name: name(person) })}
                {speaking[person] && (
                  <span className="together-voice__speaking"> · {t('rooms.voice.speaking')}</span>
                )}
              </label>
              <input
                id={`${id}-${person}`}
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round((volumes[person] ?? 1) * 100)}
                aria-valuetext={`${Math.round((volumes[person] ?? 1) * 100)} %`}
                onChange={(event) => setVolume(person, Number(event.target.value) / 100)}
              />
            </li>
          ))}
        </ul>
      )}

      {microphone && (
        <div className="field__switch">
          <input
            id={`${id}-captions`}
            type="checkbox"
            role="switch"
            className="field__switch-input"
            checked={captionsOn}
            aria-describedby={`${id}-captions-note`}
            onChange={(event) => setCaptions(event.target.checked)}
          />
          <label htmlFor={`${id}-captions`} className="field__label">
            {t('rooms.captions.toggle')}
          </label>
          <p id={`${id}-captions-note`} className="together-note">
            {t('rooms.captions.note')}
          </p>
        </div>
      )}

      {/* What the others say right now; a finished phrase goes to the chat, which says it. */}
      {lines.length > 0 && (
        <div className="together-voice__captions">
          <h4>{t('rooms.captions.title')}</h4>
          <ul>
            {lines.map(([person, line]) => (
              <li key={person}>
                {t('rooms.captions.line', { name: name(person), text: line.text })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
