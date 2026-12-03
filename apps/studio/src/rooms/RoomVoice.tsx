import { Captions, Headphones, Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Avatar } from '../components/Avatar';
import { useRoom } from './roomSession';
import { useVoice } from './voice';

/**
 * The voice chat of the room: joining with the microphone, muting it (a toggle button), leaving,
 * how loud each person is, and live captions – what is said written down, mine shown to the
 * others (and kept in the chat when a phrase ends), theirs here as they speak.
 */
export function RoomVoice() {
  const { t } = useTranslation();
  const members = useRoom((state) => state.room?.members);
  const microphone = useVoice((state) => state.microphone);
  const muted = useVoice((state) => state.muted);
  const problem = useVoice((state) => state.problem);
  const voices = useVoice((state) => state.voices);
  const volumes = useVoice((state) => state.volumes);
  const speaking = useVoice((state) => state.speaking);
  const captionsOn = useVoice((state) => state.captions);
  const { join, setMuted, leave, setVolume, setCaptions } = useVoice.getState();
  const id = useId();
  const heard = Object.keys(voices);

  return (
    <section
      className="together-section together-voice"
      aria-labelledby={`${id}-title`}
      data-connected={Boolean(microphone)}
    >
      <header className="together-voice__header">
        <span className="together-voice__icon" aria-hidden="true">
          <Headphones className="icon" />
        </span>
        <div>
          <h3 id={`${id}-title`}>{t('rooms.voice.title')}</h3>
          {microphone && (
            <p className="together-voice__status" data-muted={muted}>
              {t(muted ? 'rooms.voice.mutedState' : 'rooms.voice.inState')}
            </p>
          )}
        </div>
      </header>
      {microphone ? (
        <div className="together-voice__buttons">
          <button
            type="button"
            className="button together-voice__control"
            aria-label={t('rooms.voice.mute')}
            aria-pressed={muted}
            onClick={() => setMuted(!muted)}
          >
            {muted ? (
              <MicOff className="icon" aria-hidden="true" />
            ) : (
              <Mic className="icon" aria-hidden="true" />
            )}
            {t('rooms.voice.microphone')}
          </button>
          <button
            type="button"
            className="button together-voice__hangup"
            aria-label={t('rooms.voice.leave')}
            onClick={leave}
          >
            <PhoneOff className="icon" aria-hidden="true" />
            {t('rooms.voice.disconnect')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="button button--primary together-voice__join"
          onClick={() => void join()}
        >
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
          {heard.map((person) => {
            const member = members?.find(({ id }) => id === person);
            const name = member?.displayName ?? t('rooms.someone');
            const volume = Math.round((volumes[person] ?? 1) * 100);
            return (
              <li
                key={person}
                className="together-voice__person"
                data-speaking={speaking[person] || undefined}
              >
                <Avatar name={name} path={member?.avatarPath ?? null} />
                <div className="together-voice__person-name">
                  <strong>{name}</strong>
                  {speaking[person] && <span>{t('rooms.voice.speaking')}</span>}
                </div>
                <div className="together-voice__volume">
                  <Volume2 className="icon" aria-hidden="true" />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={volume}
                    aria-label={t('rooms.voice.volume', { name })}
                    aria-valuetext={`${volume} %`}
                    onChange={(event) => setVolume(person, Number(event.target.value) / 100)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {microphone && (
        <div className="together-voice__captions">
          <div className="together-voice__caption-setting">
            <label htmlFor={`${id}-captions`} className="field__label">
              <Captions className="icon" aria-hidden="true" />
              {t('rooms.captions.toggle')}
            </label>
            <input
              id={`${id}-captions`}
              type="checkbox"
              role="switch"
              className="field__switch-input"
              checked={captionsOn}
              aria-describedby={`${id}-captions-note`}
              onChange={(event) => setCaptions(event.target.checked)}
            />
          </div>
          <p id={`${id}-captions-note`} className="together-note">
            {t('rooms.captions.note')}
          </p>
        </div>
      )}
    </section>
  );
}
