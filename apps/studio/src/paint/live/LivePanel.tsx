import { Camera, CameraOff, Mic, MicOff } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { PaintTool } from '../PaintEngine';
import { voiceModes } from './liveDriver';
import type { DeviceState, LiveTools } from './useLiveTools';

/** How a device is, in words: its state, or why it could not start. */
function deviceState(t: TFunction, device: 'camera' | 'microphone', state: DeviceState): string {
  switch (state) {
    case 'off':
      return t(`paint.live.${device}.stopped`);
    case 'starting':
      return t(`paint.live.${device}.starting`);
    case 'on':
      return t(`paint.live.${device}.started`);
    default:
      return t(`paint.live.${device}.problem.${state}`);
  }
}

/**
 * The camera and the voice of the live tools: turning them on and off, what they see and hear in
 * words (the picture of the camera is only a mirror for the eyes), and each tool's own settings.
 */
export function LivePanel({
  tool,
  live,
  children,
}: {
  tool: PaintTool;
  live: LiveTools;
  /** The camera's picture. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const smoothId = useId();
  const followId = useId();
  const voiceName = useId();
  const { camera, microphone, report, settings, setSettings } = live;
  const cameraOn = camera === 'on';
  const wantsCamera = tool === 'hand' || tool === 'particles' || cameraOn;
  const cameraWords = deviceState(t, 'camera', camera);
  const microphoneWords = deviceState(t, 'microphone', microphone);

  return (
    <section className="paint-live" aria-label={t('paint.live.title')}>
      <h3 className="paint-choices__legend">{t('paint.live.title')}</h3>
      <p className="paint-live__intro">
        {t(
          `paint.live.intro.${tool === 'hand' || tool === 'voice' || tool === 'particles' ? tool : 'other'}`,
        )}
      </p>

      {wantsCamera && (
        <button
          type="button"
          className={`button button--small${cameraOn ? '' : ' button--primary'}`}
          aria-pressed={cameraOn}
          disabled={camera === 'starting'}
          onClick={() => void live.toggleCamera()}
        >
          {cameraOn ? (
            <CameraOff className="icon" aria-hidden="true" />
          ) : (
            <Camera className="icon" aria-hidden="true" />
          )}
          {t(cameraOn ? 'paint.live.camera.off' : 'paint.live.camera.on')}
        </button>
      )}
      {(tool === 'voice' || microphone === 'on') && (
        <button
          type="button"
          className={`button button--small${microphone === 'on' ? '' : ' button--primary'}`}
          aria-pressed={microphone === 'on'}
          disabled={microphone === 'starting'}
          onClick={() => void live.toggleMicrophone()}
        >
          {microphone === 'on' ? (
            <MicOff className="icon" aria-hidden="true" />
          ) : (
            <Mic className="icon" aria-hidden="true" />
          )}
          {t(microphone === 'on' ? 'paint.live.microphone.off' : 'paint.live.microphone.on')}
        </button>
      )}

      <p className="paint-live__state">
        {wantsCamera && <span>{cameraWords}</span>}
        {(tool === 'voice' || microphone === 'on') && <span>{microphoneWords}</span>}
      </p>

      {children}
      {cameraOn && (
        <dl className="paint-live__seen">
          <div>
            <dt>{t('paint.live.handLabel')}</dt>
            <dd>
              {report.handVisible
                ? t(`paint.live.gesture.${report.gesture}`)
                : t('paint.live.hand.none')}
            </dd>
          </div>
          <div>
            <dt>{t('paint.live.moodLabel')}</dt>
            <dd>{t(`paint.live.mood.${report.mood}`)}</dd>
          </div>
        </dl>
      )}

      {tool === 'hand' && (
        <>
          <button
            type="button"
            className="button button--small"
            aria-pressed={settings.handPaused}
            onClick={() => setSettings({ ...settings, handPaused: !settings.handPaused })}
          >
            {t(settings.handPaused ? 'paint.live.resume' : 'paint.live.pause')}
          </button>
          <div className="field__switch">
            <input
              id={smoothId}
              type="checkbox"
              role="switch"
              className="field__switch-input"
              checked={settings.smoothing > 0}
              onChange={(event) =>
                setSettings({ ...settings, smoothing: event.target.checked ? 0.6 : 0 })
              }
            />
            <label htmlFor={smoothId} className="field__label">
              {t('paint.live.smooth')}
            </label>
          </div>
        </>
      )}

      {tool === 'voice' && (
        <fieldset className="paint-choices">
          <legend className="visually-hidden">{t('paint.live.voiceMode')}</legend>
          {voiceModes.map((mode) => (
            <label key={mode} className="paint-choice">
              <input
                type="radio"
                name={voiceName}
                className="paint-choice__input"
                checked={settings.voiceMode === mode}
                onChange={() => setSettings({ ...settings, voiceMode: mode })}
              />
              <span className="paint-choice__label">{t(`paint.live.voice.${mode}`)}</span>
            </label>
          ))}
        </fieldset>
      )}

      {(tool === 'particles' || tool === 'voice') && (
        <div className="field__switch">
          <input
            id={followId}
            type="checkbox"
            role="switch"
            className="field__switch-input"
            checked={live.followMood}
            onChange={(event) => live.setFollowMood(event.target.checked)}
          />
          <label htmlFor={followId} className="field__label">
            {t('paint.live.followMood')}
          </label>
        </div>
      )}

      <p className="paint-live__privacy">{t('paint.live.privacy')}</p>
    </section>
  );
}
