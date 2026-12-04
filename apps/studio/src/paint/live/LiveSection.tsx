import { brushStyles, moodColors } from '@ssb/paint';
import {
  Atom,
  AudioLines,
  AudioWaveform,
  Brush,
  Feather,
  Hand,
  Highlighter,
  type LucideIcon,
  Mic,
  Pen,
  Pencil,
  Smile,
  SprayCan,
  Zap,
} from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { DrawnIcon } from '../../art/DrawnIcon';
import { useVoiceStore } from '../../editor/voice/voiceStore';
import type { PaintOptions, PaintTool } from '../PaintEngine';
import type { LiveTools } from './useLiveTools';

/** The tools that paint with the hand, the voice or a swarm, in the order of their squares. */
export const sectionTools = ['hand', 'voice', 'particles'] as const satisfies readonly PaintTool[];

const toolIcons: Record<(typeof sectionTools)[number], LucideIcon> = {
  hand: Hand,
  voice: AudioLines,
  particles: Atom,
};

const brushIcons: Record<(typeof brushStyles)[number], LucideIcon> = {
  brush: Brush,
  pen: Pen,
  pencil: Pencil,
  marker: Highlighter,
  calligraphy: Feather,
  spray: SprayCan,
  neon: Zap,
};

/** The moods the camera tells apart, with their colours (a calm face keeps the colour). */
const moods = Object.keys(moodColors) as (keyof typeof moodColors)[];

/**
 * A group of square choices, three in a row, as native radio buttons: the arrow keys move between
 * them. The same tiles as the tools of "Рисунка".
 */
function Squares<Id extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: readonly { id: Id; label: string; icon: ReactNode }[];
  value: string;
  onChange(id: Id): void;
}) {
  const name = useId();
  return (
    <fieldset className="paint-choices paint-choices--grid">
      <legend className="paint-choices__legend">{legend}</legend>
      {options.map((option) => (
        <label key={option.id} className="paint-choice">
          <input
            type="radio"
            name={name}
            value={option.id}
            checked={value === option.id}
            onChange={() => onChange(option.id)}
            className="paint-choice__input"
          />
          <span className="paint-choice__label">
            {option.icon}
            <span className="paint-choice__text">{option.label}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** A switch with its name (after a picture of it) and a line under it that says what it does. */
function Switch({
  checked,
  onChange,
  label,
  icon,
  help,
}: {
  checked: boolean;
  onChange(on: boolean): void;
  label: string;
  icon: ReactNode;
  help: ReactNode;
}) {
  const id = useId();
  const helpId = useId();
  return (
    <div className="live-section__switch">
      <div className="field__switch">
        <input
          id={id}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={checked}
          aria-describedby={helpId}
          onChange={(event) => onChange(event.target.checked)}
        />
        <label htmlFor={id} className="field__label live-section__switch-label">
          {icon}
          {label}
        </label>
      </div>
      <div id={helpId} className="live-section__help">
        {help}
      </div>
    </div>
  );
}

/**
 * "Ръка и глас": painting with a finger in front of the camera, with the voice or with a swarm;
 * the kind of brush, as squares; and what the voice and the face change while painting – the
 * colour said in Bulgarian or English, the size by how high the voice is, and the colour by the
 * mood of the face. The camera's and the microphone's own settings follow (`children`).
 */
export function LiveSection({
  options,
  onOptions,
  live,
  children,
}: {
  options: PaintOptions;
  onOptions(change: Partial<PaintOptions>): void;
  live: LiveTools;
  /** The panel of the camera and the microphone. */
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const supported = useVoiceStore((state) => state.supported);
  const handsFree = useVoiceStore((state) => state.handsFree);
  const controls = useVoiceStore((state) => state.controls);
  const voiceTitleId = useId();

  return (
    <div className="live-section">
      <p className="live-section__intro">{t('paint.live.section.intro')}</p>

      <Squares
        legend={t('paint.live.section.tools')}
        options={sectionTools.map((tool) => ({
          id: tool,
          label: t(`paint.tools.${tool}`),
          icon: <DrawnIcon name={`tool-${tool}`} icon={toolIcons[tool]} size="large" />,
        }))}
        value={options.tool}
        onChange={(tool) => onOptions({ tool })}
      />

      <Squares
        legend={t('paint.brushLegend')}
        options={brushStyles.map((style) => ({
          id: style,
          label: t(`paint.brush.${style}`),
          icon: <DrawnIcon name={`brush-${style}`} icon={brushIcons[style]} size="large" />,
        }))}
        value={options.brush}
        // The brush is the hand's: with the voice or the swarm chosen, the hand comes with it.
        onChange={(brush) =>
          onOptions(
            options.tool === 'brush' || options.tool === 'hand'
              ? { brush }
              : { brush, tool: 'hand' },
          )
        }
      />

      <section className="live-section__group" aria-labelledby={voiceTitleId}>
        <h3 id={voiceTitleId} className="paint-choices__legend">
          {t('paint.live.section.voiceAndMood')}
        </h3>

        <div className="live-section__say">
          <p className="live-section__help">{t('paint.live.section.sayColour')}</p>
          {supported && controls ? (
            <button
              type="button"
              className={`button button--small${handsFree ? '' : ' button--primary'}`}
              aria-pressed={handsFree}
              onClick={() => controls.setHandsFree(!handsFree)}
            >
              <DrawnIcon name="live-say-colour" icon={Mic} />
              {t(handsFree ? 'paint.live.section.stopColours' : 'paint.live.section.listenColours')}
            </button>
          ) : (
            <p className="live-section__help">{t('paint.live.section.noSpeech')}</p>
          )}
        </div>

        <Switch
          checked={live.sizeByVoice}
          onChange={live.setSizeByVoice}
          label={t('paint.live.byPitch.label')}
          icon={<DrawnIcon name="live-pitch" icon={AudioWaveform} />}
          help={t('paint.live.byPitch.help')}
        />

        <Switch
          checked={live.followMood}
          onChange={live.setFollowMood}
          label={t('paint.live.byMood.label')}
          icon={<DrawnIcon name="live-mood" icon={Smile} />}
          help={
            <>
              <p className="live-section__help">{t('paint.live.byMood.help')}</p>
              <ul className="live-moods" aria-label={t('paint.live.byMood.legend')}>
                {moods.map((mood) => (
                  <li key={mood} className="live-moods__item">
                    <span
                      className="live-moods__swatch"
                      style={{ background: moodColors[mood] }}
                      aria-hidden="true"
                    />
                    {t('paint.live.byMood.item', {
                      mood: t(`paint.live.mood.${mood}`),
                      colour: t(`paint.live.byMood.colours.${mood}`),
                    })}
                  </li>
                ))}
              </ul>
              {live.followMood && live.camera === 'on' && (
                <p className="live-section__state">
                  <Smile className="icon" aria-hidden="true" />
                  {t('paint.live.byMood.now', { mood: t(`paint.live.mood.${live.report.mood}`) })}
                </p>
              )}
            </>
          }
        />
      </section>

      {children}
    </div>
  );
}
