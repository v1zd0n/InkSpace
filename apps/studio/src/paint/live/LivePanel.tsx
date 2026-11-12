import { Camera, CameraOff, Check, Circle, Mic, MicOff } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { PaintTool } from '../PaintEngine';
import { handModes, voiceModes } from './liveDriver';
import type { DeviceState, LiveTools } from './useLiveTools';
import { DrawnIcon } from '../../art/DrawnIcon';
import { useVoiceStore } from '../../editor/voice/voiceStore';

/** The first steps with the hand, each ticked off in words and with a mark once it is seen. */
function HandSteps({ live }: { live: LiveTools }) {
  const { t } = useTranslation();
  const titleId = useId();
  const steps = (['hand', 'pinch', 'lift'] as const).map((step) => ({
    step,
    done: live.tutorial[step],
  }));
  return (
    <section className="paint-live__steps" aria-labelledby={titleId}>
      <h4 id={titleId} className="paint-live__label">
        {t('paint.live.tutorial.title')}
      </h4>
      <ol className="paint-live__step-list">
        {steps.map(({ step, done }) => (
          <li key={step} className="paint-live__step" data-done={done || undefined}>
            {done ? (
              <Check className="icon" aria-hidden="true" />
            ) : (
              <Circle className="icon" aria-hidden="true" />
            )}
            <span>{t(`paint.live.tutorial.${step}`)}</span>
            <span className="paint-live__step-state">
              {t(done ? 'paint.live.tutorial.ticked' : 'paint.live.tutorial.todo')}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Setting the pinch for this hand: the button, the step being measured, and going back. */
function PinchSetting({ live }: { live: LiveTools }) {
  const { t } = useTranslation();
  const noteId = useId();
  const measuring =
    live.calibration?.step === 'apart' || live.calibration?.step === 'pinched'
      ? live.calibration.step
      : null;
  return (
    <div className="paint-live__calibrate">
      {measuring ? (
        <p className="paint-live__state">{t(`paint.live.calibrate.${measuring}`)}</p>
      ) : (
        <>
          {live.calibration?.step === 'failed' && (
            <p className="paint-live__state">{t('paint.live.calibrate.failed')}</p>
          )}
          {live.settings.pinch && (
            <p className="paint-live__state">{t('paint.live.calibrate.custom')}</p>
          )}
          <button
            type="button"
            className="button button--small"
            disabled={live.camera !== 'on'}
            aria-describedby={live.camera !== 'on' ? noteId : undefined}
            onClick={live.calibrate}
          >
            {t(live.settings.pinch ? 'paint.live.calibrate.again' : 'paint.live.calibrate.button')}
          </button>
          {live.camera !== 'on' && (
            <p id={noteId} className="paint-live__note">
              {t('paint.live.calibrate.needsCamera')}
            </p>
          )}
          {live.settings.pinch && (
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={live.resetPinch}
            >
              {t('paint.live.calibrate.resetButton')}
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** The groups of voice commands shown in the panel, each a line of examples. */
const commandGroups = ['colour', 'size', 'brush', 'tool', 'hand', 'other'] as const;

/** The short voice commands while painting, and listening for them without a hand. */
function PaintCommandsHelp() {
  const { t } = useTranslation();
  const supported = useVoiceStore((state) => state.supported);
  const handsFree = useVoiceStore((state) => state.handsFree);
  const controls = useVoiceStore((state) => state.controls);
  return (
    <details className="paint-live__commands">
      <summary>{t('paint.live.commands.title')}</summary>
      <p className="paint-live__note">{t('paint.live.commands.intro')}</p>
      <ul className="paint-live__command-list">
        {commandGroups.map((group) => (
          <li key={group}>{t(`paint.live.commands.${group}`)}</li>
        ))}
      </ul>
      {supported && controls && (
        <button
          type="button"
          className="button button--small"
          aria-pressed={handsFree}
          onClick={() => controls.setHandsFree(!handsFree)}
        >
          {t(handsFree ? 'paint.live.commands.stopListening' : 'paint.live.commands.listen')}
        </button>
      )}
    </details>
  );
}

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
  const reachId = useId();
  const handName = useId();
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
            <DrawnIcon name="live-camera" icon={Camera} />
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
            <DrawnIcon name="live-microphone" icon={Mic} />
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
              {!report.handVisible
                ? t('paint.live.hand.none')
                : tool === 'hand' && settings.handMode === 'pinch'
                  ? t(report.painting ? 'paint.live.pinch.down' : 'paint.live.pinch.up')
                  : t(`paint.live.gesture.${report.gesture}`)}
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
          <fieldset className="paint-choices paint-live__modes">
            <legend className="paint-live__label">{t('paint.live.handMode.label')}</legend>
            {handModes.map((mode) => (
              <label key={mode} className="paint-choice">
                <input
                  type="radio"
                  name={handName}
                  className="paint-choice__input"
                  checked={settings.handMode === mode}
                  onChange={() => setSettings({ ...settings, handMode: mode })}
                />
                <span className="paint-choice__label">{t(`paint.live.handMode.${mode}`)}</span>
              </label>
            ))}
          </fieldset>
          <div className="paint-live__slider">
            <label htmlFor={smoothId} className="paint-live__label">
              {t('paint.live.smooth')}
            </label>
            <input
              id={smoothId}
              type="range"
              min={0}
              max={100}
              step={10}
              value={Math.round(settings.smoothing * 100)}
              aria-valuetext={t('paint.live.percent', {
                value: Math.round(settings.smoothing * 100),
              })}
              onChange={(event) =>
                setSettings({ ...settings, smoothing: Number(event.target.value) / 100 })
              }
            />
          </div>
          <div className="paint-live__slider">
            <label htmlFor={reachId} className="paint-live__label">
              {t('paint.live.reach.label')}
            </label>
            <input
              id={reachId}
              type="range"
              min={0}
              max={30}
              step={5}
              value={Math.round(settings.reach * 100)}
              aria-valuetext={t(
                settings.reach >= 0.2
                  ? 'paint.live.reach.small'
                  : settings.reach >= 0.1
                    ? 'paint.live.reach.middle'
                    : 'paint.live.reach.large',
              )}
              onChange={(event) =>
                setSettings({ ...settings, reach: Number(event.target.value) / 100 })
              }
            />
          </div>
          <button
            type="button"
            className="button button--small"
            aria-pressed={settings.handPaused}
            onClick={() => setSettings({ ...settings, handPaused: !settings.handPaused })}
          >
            {t(settings.handPaused ? 'paint.live.resume' : 'paint.live.pause')}
          </button>
          {cameraOn && report.hint && (
            <p className="paint-live__hint">{t(`paint.live.hint.${report.hint}`)}</p>
          )}
          {cameraOn && live.showTutorial && <HandSteps live={live} />}
          <button
            type="button"
            className="button button--small button--ghost"
            aria-pressed={live.showTutorial}
            onClick={live.toggleTutorial}
          >
            {t(live.showTutorial ? 'paint.live.tutorial.hide' : 'paint.live.tutorial.show')}
          </button>
          {settings.handMode === 'pinch' && <PinchSetting live={live} />}
          <p className="paint-live__note">{t('paint.live.wheel.help')}</p>
        </>
      )}
      <PaintCommandsHelp />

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
