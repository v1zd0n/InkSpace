import { brushStyles } from '@ssb/paint';
import {
  AudioLines,
  AudioWaveform,
  Brush,
  Eraser,
  Feather,
  Hand,
  HandGrab,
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
import type { PaintOptions, PaintTool } from '../PaintEngine';
import { useColourListening } from '../voice/useColourListening';
import { paletteMoods } from './moodPalette';
import type { LiveTools } from './useLiveTools';

/** The squares of the tools, in their order: the hand paints, or erases with "Гума"; the voice. */
export const sectionTools = ['hand', 'erase', 'voice'] as const;
type SectionTool = (typeof sectionTools)[number];

const toolIcons: Record<SectionTool, LucideIcon> = {
  hand: Hand,
  erase: Eraser,
  voice: AudioLines,
};

/** The drawn icon of a square (the hand's eraser is the eraser's). */
const toolPicture = (tool: SectionTool) => (tool === 'erase' ? 'tool-eraser' : `tool-${tool}`);

const brushIcons: Record<(typeof brushStyles)[number], LucideIcon> = {
  brush: Brush,
  pen: Pen,
  pencil: Pencil,
  marker: Highlighter,
  calligraphy: Feather,
  spray: SprayCan,
  neon: Zap,
};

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

/** The colour of each mood, which people may change; kept in this browser. */
function MoodColours({ live }: { live: LiveTools }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <details className="live-section__more">
      <summary>{t('paint.live.byMood.colours')}</summary>
      <ul className="live-moods">
        {paletteMoods.map((mood) => (
          <li key={mood} className="live-moods__item">
            <input
              id={`${id}-${mood}`}
              type="color"
              className="paint-colour__input"
              value={live.moodPalette[mood]}
              onChange={(event) => live.setMoodColour(mood, event.target.value)}
            />
            <label htmlFor={`${id}-${mood}`}>
              {t(`paint.live.mood.${mood}`)}{' '}
              <span className="paint-colour__code">{live.moodPalette[mood]}</span>
            </label>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="button button--small button--ghost"
        onClick={live.resetMoodColours}
      >
        {t('paint.live.byMood.resetButton')}
      </button>
    </details>
  );
}

/**
 * "Ръка и глас", top to bottom: the camera and the microphone (`camera`), which stay in view
 * while the rest scrolls; what paints – the hand, its eraser, the voice; the size set with two
 * fingers; the kinds of brush; the tool's own settings (`more`); and what the voice and the face
 * change: a colour said in Bulgarian or English, the size by how high the voice is, and the
 * colour by the mood of the face (whose colours people may change).
 */
export function LiveSection({
  options,
  onOptions,
  onColourSaid,
  live,
  camera,
  more,
}: {
  options: PaintOptions;
  onOptions(change: Partial<PaintOptions>): void;
  /** A colour heard while listening for colours (it says what changed). */
  onColourSaid(colour: string): void;
  live: LiveTools;
  /** The camera and the microphone, with the camera's picture. */
  camera: ReactNode;
  /** The settings of the chosen tool. */
  more: ReactNode;
}) {
  const { t } = useTranslation();
  const colours = useColourListening(onColourSaid);
  const voiceTitleId = useId();
  const sizingHelpId = useId();
  const erasing = options.tool === 'hand' && Boolean(live.settings.handErase);
  const sizing = Boolean(live.settings.sizing);

  const chooseTool = (tool: SectionTool) => {
    const paintTool: PaintTool = tool === 'erase' ? 'hand' : tool;
    live.setSettings((current) => ({ ...current, handErase: tool === 'erase' }));
    if (paintTool !== options.tool) onOptions({ tool: paintTool });
  };

  return (
    <div className="live-section">
      <div className="live-section__camera">{camera}</div>

      <Squares
        legend={t('paint.live.section.tools')}
        options={sectionTools.map((tool) => ({
          id: tool,
          label: t(tool === 'erase' ? 'paint.live.section.erase' : `paint.tools.${tool}`),
          icon: <DrawnIcon name={toolPicture(tool)} icon={toolIcons[tool]} size="large" />,
        }))}
        value={erasing ? 'erase' : options.tool}
        onChange={chooseTool}
      />

      <div className="live-section__say">
        <button
          type="button"
          className={`button button--small${sizing ? ' button--primary' : ''}`}
          aria-pressed={sizing}
          aria-describedby={sizingHelpId}
          onClick={() => {
            if (!sizing && options.tool !== 'hand') onOptions({ tool: 'hand' });
            live.toggleSizing();
          }}
        >
          <DrawnIcon name="hand-pinch" icon={HandGrab} />
          {t('paint.live.pinchSize.button')}
        </button>
        <p id={sizingHelpId} className="live-section__help">
          {sizing
            ? t(
                live.report.otherHand
                  ? 'paint.live.pinchSize.nowStop'
                  : 'paint.live.pinchSize.nowSize',
                { size: options.paint.size },
              )
            : t('paint.live.pinchSize.help')}
        </p>
      </div>

      <Squares
        legend={t('paint.brushLegend')}
        options={brushStyles.map((style) => ({
          id: style,
          label: t(`paint.brush.${style}`),
          icon: <DrawnIcon name={`brush-${style}`} icon={brushIcons[style]} size="large" />,
        }))}
        value={options.brush}
        // The brush is the hand's: with the voice chosen, the hand comes with it.
        onChange={(brush) =>
          onOptions(
            options.tool === 'brush' || options.tool === 'hand'
              ? { brush }
              : { brush, tool: 'hand' },
          )
        }
      />

      {more}

      <section className="live-section__group" aria-labelledby={voiceTitleId}>
        <h3 id={voiceTitleId} className="paint-choices__legend">
          {t('paint.live.section.voiceAndMood')}
        </h3>

        <div className="live-section__say">
          {colours.supported ? (
            <button
              type="button"
              className={`button button--small${colours.listening ? '' : ' button--primary'}`}
              aria-pressed={colours.listening}
              onClick={colours.toggle}
            >
              <DrawnIcon name="live-say-colour" icon={Mic} />
              {t(
                colours.listening
                  ? 'paint.live.section.stopColours'
                  : 'paint.live.section.listenColours',
              )}
            </button>
          ) : (
            <p className="live-section__help">{t('paint.live.section.noSpeech')}</p>
          )}
          <p className="live-section__help">
            {colours.listening && colours.heard
              ? t('paint.live.colours.heard', { said: colours.heard })
              : t('paint.live.section.sayColour')}
          </p>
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
              {t('paint.live.byMood.help')}
              {live.followMood && live.camera === 'on' && (
                <span className="live-section__state">
                  {' '}
                  {t('paint.live.byMood.now', { mood: t(`paint.live.mood.${live.report.mood}`) })}
                </span>
              )}
            </>
          }
        />
        <MoodColours live={live} />
      </section>
    </div>
  );
}
