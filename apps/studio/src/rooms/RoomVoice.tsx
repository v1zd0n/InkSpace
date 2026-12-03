import { Captions, Headphones, Mic, MicOff, PhoneOff, SlidersHorizontal } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Avatar } from '../components/Avatar';
import { useRoom } from './roomSession';
import { useVoice } from './voice';

export function RoomVoice() {
  const { t } = useTranslation();
  const members = useRoom((state) => state.room?.members);
  const me = useRoom((state) => state.me);
  const people = useRoom((state) => state.people);
  const microphone = useVoice((state) => state.microphone);
  const muted = useVoice((state) => state.muted);
  const problem = useVoice((state) => state.problem);
  const voices = useVoice((state) => state.voices);
  const volumes = useVoice((state) => state.volumes);
  const speaking = useVoice((state) => state.speaking);
  const captionsOn = useVoice((state) => state.captions);
  const { join, setMuted, leave, setVolume, setCaptions } = useVoice.getState();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const id = useId();
  const heard = Object.keys(voices).filter((person) => person !== me);
  const participants = microphone && me ? [me, ...heard] : heard;
  const settingsLabel = t('rooms.voice.settings');
  const micLabel = t('rooms.voice.mute');
  const leaveLabel = t('rooms.voice.leave');
  const memberOf = (person: string) => members?.find((member) => member.id === person);

  return (
    <section className="together-section together-voice" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="together-channel-title">
        <Headphones className="icon" aria-hidden="true" />
        {t('rooms.voice.title')}
      </h3>

      {participants.length > 0 && (
        <ul className="together-voice__people" aria-label={t('rooms.voice.participants')}>
          {participants.map((person) => {
            const member = memberOf(person);
            const name = member?.displayName ?? t('rooms.someone');
            const personMuted = person === me ? muted : people[person]?.voice.muted;
            const talking = !personMuted && speaking[person];
            const status = personMuted
              ? t('rooms.voice.mutedState')
              : talking
                ? t('rooms.voice.speaking')
                : null;
            return (
              <li
                key={person}
                className="together-voice__person"
                data-speaking={talking || undefined}
                title={name}
              >
                <span className="together-voice__portrait">
                  <Avatar name={name} path={member?.avatarPath ?? null} />
                  {personMuted && (
                    <span className="together-voice__mute-badge" aria-hidden="true">
                      <MicOff />
                    </span>
                  )}
                </span>
                <span className="together-voice__name">{name}</span>
                {status && <span className="visually-hidden">{status}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <div className="together-voice__bar">
        {microphone ? (
          <p className="together-voice__status" data-muted={muted}>
            {t(muted ? 'rooms.voice.mutedState' : 'rooms.voice.inState')}
          </p>
        ) : (
          <button type="button" className="together-voice__join" onClick={() => void join()}>
            <Mic className="icon" aria-hidden="true" />
            {t('rooms.voice.join')}
          </button>
        )}

        {microphone && (
          <button
            type="button"
            className="together-voice__action"
            aria-label={micLabel}
            title={micLabel}
            aria-pressed={muted}
            onClick={() => setMuted(!muted)}
          >
            {muted ? (
              <MicOff className="icon" aria-hidden="true" />
            ) : (
              <Mic className="icon" aria-hidden="true" />
            )}
          </button>
        )}
        {(microphone || heard.length > 0) && (
          <button
            type="button"
            className="together-voice__action"
            aria-label={settingsLabel}
            title={settingsLabel}
            aria-expanded={settingsOpen}
            aria-controls={`${id}-settings`}
            onClick={() => setSettingsOpen(!settingsOpen)}
          >
            <SlidersHorizontal className="icon" aria-hidden="true" />
          </button>
        )}
        {microphone && (
          <button
            type="button"
            className="together-voice__action together-voice__hangup"
            aria-label={leaveLabel}
            title={leaveLabel}
            onClick={() => {
              setSettingsOpen(false);
              leave();
            }}
          >
            <PhoneOff className="icon" aria-hidden="true" />
          </button>
        )}
      </div>

      {problem && (
        <p role="alert" className="form-alert">
          {t(`rooms.voice.problems.${problem}`)}
        </p>
      )}

      <div
        id={`${id}-settings`}
        className="together-voice__settings"
        hidden={!settingsOpen || (!microphone && heard.length === 0)}
      >
        {heard.map((person) => {
          const name = memberOf(person)?.displayName ?? t('rooms.someone');
          const volume = Math.round((volumes[person] ?? 1) * 100);
          return (
            <label key={person} className="together-voice__volume">
              {t('rooms.voice.volume', { name })}
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={volume}
                aria-valuetext={`${volume} %`}
                onChange={(event) => setVolume(person, Number(event.target.value) / 100)}
              />
            </label>
          );
        })}

        {microphone && (
          <div className="together-voice__captions">
            <label className="together-voice__caption-setting">
              <span>
                <Captions className="icon" aria-hidden="true" />
                {t('rooms.captions.toggle')}
              </span>
              <input
                type="checkbox"
                role="switch"
                className="field__switch-input"
                checked={captionsOn}
                aria-describedby={`${id}-captions-note`}
                onChange={(event) => setCaptions(event.target.checked)}
              />
            </label>
            <p id={`${id}-captions-note`} className="together-note">
              {t('rooms.captions.note')}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
