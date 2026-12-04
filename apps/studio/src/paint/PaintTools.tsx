import { brushStyles, lineKinds, nextPaintZoom, shapeKinds } from '@ssb/paint';
import {
  Brush,
  Eraser,
  Feather,
  Highlighter,
  type LucideIcon,
  Maximize,
  PaintBucket,
  Paintbrush,
  Pen,
  Pencil,
  Pipette,
  Redo2,
  Shapes,
  Slash,
  Sparkles,
  SprayCan,
  SquareDashedMousePointer,
  Trash2,
  Type,
  Undo2,
  Zap,
  Atom,
  AudioLines,
  Hand,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { useTranslation } from 'react-i18next';

import { liveTools, type PaintOptions, type PaintTool, paintTools } from './PaintEngine';
import { PaintGlyph } from './PaintGlyph';
import { fontChoices, type FontChoice } from './paintFonts';
import { DrawnIcon } from '../art/DrawnIcon';

/** The tools without the hand, the voice and the swarm, which the editor shows in "Ръка и глас". */
const deskTools = paintTools.filter((tool) => !liveTools.has(tool));
/** Every tool a guest gets, with the hand and the voice (the swarm of particles is gone). */
const allTools = paintTools.filter((tool) => tool !== 'particles');

const toolIcons: Record<PaintTool, LucideIcon> = {
  brush: Paintbrush,
  line: Slash,
  shape: Shapes,
  burst: Sparkles,
  fill: PaintBucket,
  text: Type,
  select: SquareDashedMousePointer,
  eyedropper: Pipette,
  eraser: Eraser,
  particles: Atom,
  hand: Hand,
  voice: AudioLines,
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

/** Colours offered beside the picker: the site's own first, then the desk's. */
const deskColors = [
  '#2a2522',
  '#ffffff',
  '#ff5a5a',
  '#ff8b5a',
  '#ffd45a',
  '#1e5a46',
  '#2f5bc4',
  '#8a6a4a',
];

interface Option {
  id: string;
  label: string;
  icon: ReactNode;
}

/** A group of choices as native radio buttons: the arrow keys move between them. */
function Choices({
  legend,
  hiddenLegend = false,
  options,
  value,
  onChange,
  className,
}: {
  legend: string;
  hiddenLegend?: boolean;
  options: readonly Option[];
  value: string;
  onChange(id: string): void;
  className?: string;
}) {
  const name = useId();
  return (
    <fieldset className={`paint-choices ${className ?? ''}`}>
      <legend className={hiddenLegend ? 'visually-hidden' : 'paint-choices__legend'}>
        {legend}
      </legend>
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

interface PaintToolsProps {
  options: PaintOptions;
  onOptions(change: Partial<PaintOptions>): void;
  fontChoice: FontChoice;
  onFontChoice(choice: FontChoice): void;
  siteColors: readonly string[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  zoom: number;
  onZoom(zoom: number): void;
  canClear: boolean;
  onClear(): void;
  /**
   * The settings of the camera and the voice, right under the tools. Given (a guest's painting,
   * with no "Ръка и глас" beside it), the hand, the voice and the swarm are among the tools here.
   */
  live?: ReactNode;
}

/**
 * The tools of the painting, top to bottom: what to paint with, its kind (brush, line, shape,
 * font), the colour, the size and the opacity, symmetry, then undo, zoom and clear. Every choice
 * is a native control with a visible name.
 */
export function PaintTools(props: PaintToolsProps) {
  const { t } = useTranslation();
  const { options, onOptions } = props;
  const sizeId = useId();
  const opacityId = useId();
  const colorId = useId();
  const symmetryId = useId();
  const filledId = useId();
  const fontId = useId();
  const swatches = [
    ...new Set([...props.siteColors, ...deskColors].map((color) => color.toLowerCase())),
  ].slice(0, 12);
  const usesColour = !['eraser', 'select', 'eyedropper'].includes(options.tool);

  // A drawn picture of the tool when there is one, else its line icon.
  const icon = (Icon: LucideIcon, picture: string) => (
    <DrawnIcon name={picture} icon={Icon} size="large" />
  );

  return (
    <div className="paint-tools">
      <Choices
        legend={t('paint.toolsLegend')}
        hiddenLegend
        className="paint-choices--tools"
        options={(props.live === undefined ? deskTools : allTools).map((tool) => ({
          id: tool,
          label: t(`paint.tools.${tool}`),
          icon: icon(toolIcons[tool], `tool-${tool}`),
        }))}
        value={options.tool}
        onChange={(tool) => onOptions({ tool: tool as PaintTool })}
      />

      {options.tool === 'brush' && (
        <Choices
          legend={t('paint.brushLegend')}
          options={brushStyles.map((style) => ({
            id: style,
            label: t(`paint.brush.${style}`),
            icon: icon(brushIcons[style], `brush-${style}`),
          }))}
          value={options.brush}
          onChange={(brush) => onOptions({ brush: brush as PaintOptions['brush'] })}
        />
      )}
      {options.tool === 'line' && (
        <Choices
          legend={t('paint.lineLegend')}
          options={lineKinds.map((kind) => ({
            id: kind,
            label: t(`paint.line.${kind}`),
            icon: <PaintGlyph line={kind} />,
          }))}
          value={options.line}
          onChange={(line) => onOptions({ line: line as PaintOptions['line'] })}
        />
      )}
      {options.tool === 'shape' && (
        <>
          <Choices
            legend={t('paint.shapeLegend')}
            className="paint-choices--grid"
            options={shapeKinds.map((kind) => ({
              id: kind,
              label: t(`paint.shape.${kind}`),
              icon: <PaintGlyph shape={kind} />,
            }))}
            value={options.shape}
            onChange={(shape) => onOptions({ shape: shape as PaintOptions['shape'] })}
          />
          <div className="field__switch">
            <input
              id={filledId}
              type="checkbox"
              role="switch"
              className="field__switch-input"
              checked={options.filled}
              onChange={(event) => onOptions({ filled: event.target.checked })}
            />
            <label htmlFor={filledId} className="field__label">
              {t('paint.filled')}
            </label>
          </div>
        </>
      )}
      {props.live}
      {options.tool === 'text' && (
        <div className="field">
          <label htmlFor={fontId} className="field__label">
            {t('paint.font.label')}
          </label>
          <select
            id={fontId}
            className="field__input"
            value={props.fontChoice}
            onChange={(event) => props.onFontChoice(event.target.value as FontChoice)}
          >
            {fontChoices.map((choice) => (
              <option key={choice} value={choice}>
                {t(`paint.font.${choice}`)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="paint-colour" aria-disabled={usesColour ? undefined : true}>
        <div className="paint-colour__pick">
          <input
            id={colorId}
            type="color"
            className="paint-colour__input"
            value={options.paint.color}
            onChange={(event) =>
              onOptions({ paint: { ...options.paint, color: event.target.value } })
            }
          />
          <label htmlFor={colorId} className="field__label">
            {t('paint.color')} <span className="paint-colour__code">{options.paint.color}</span>
          </label>
        </div>
        <div role="group" aria-label={t('paint.swatches')} className="paint-swatches">
          {swatches.map((color) => (
            <button
              key={color}
              type="button"
              className="paint-swatch"
              style={{ background: color }}
              aria-label={t('paint.swatch', { color })}
              aria-pressed={options.paint.color.toLowerCase() === color}
              onClick={() => onOptions({ paint: { ...options.paint, color } })}
            />
          ))}
        </div>
      </div>

      <div className="paint-slider">
        <label htmlFor={sizeId} className="field__label">
          {t('paint.size')}
        </label>
        <input
          id={sizeId}
          type="range"
          min={1}
          max={80}
          value={options.paint.size}
          aria-valuetext={t('paint.pixels', { count: options.paint.size })}
          onChange={(event) =>
            onOptions({ paint: { ...options.paint, size: Number(event.target.value) } })
          }
        />
        <output htmlFor={sizeId}>{t('paint.pixels', { count: options.paint.size })}</output>
      </div>
      <div className="paint-slider">
        <label htmlFor={opacityId} className="field__label">
          {t('paint.opacity')}
        </label>
        <input
          id={opacityId}
          type="range"
          min={5}
          max={100}
          step={5}
          value={Math.round(options.paint.opacity * 100)}
          aria-valuetext={t('paint.percent', { value: Math.round(options.paint.opacity * 100) })}
          onChange={(event) =>
            onOptions({ paint: { ...options.paint, opacity: Number(event.target.value) / 100 } })
          }
        />
        <output htmlFor={opacityId}>
          {t('paint.percent', { value: Math.round(options.paint.opacity * 100) })}
        </output>
      </div>

      <div className="field__switch">
        <input
          id={symmetryId}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={options.symmetry}
          onChange={(event) => onOptions({ symmetry: event.target.checked })}
        />
        <label htmlFor={symmetryId} className="field__label">
          {t('paint.symmetry')}
        </label>
      </div>

      <div className="paint-actions">
        <div role="group" aria-label={t('sketch.history')} className="paint-actions__history">
          <button
            type="button"
            className="button button--small"
            aria-disabled={props.canUndo ? undefined : true}
            aria-keyshortcuts="Control+Z Meta+Z"
            onClick={props.onUndo}
          >
            <DrawnIcon name="undo" icon={Undo2} />
            {t('editor.undo')}
          </button>
          <button
            type="button"
            className="button button--small"
            aria-disabled={props.canRedo ? undefined : true}
            aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"
            onClick={props.onRedo}
          >
            <DrawnIcon name="redo" icon={Redo2} />
            {t('editor.redo')}
          </button>
        </div>

        <div role="group" aria-label={t('sketch.zoom.label')} className="paint-actions__zoom">
          <button
            type="button"
            className="button button--small button--icon"
            aria-label={t('sketch.zoom.out')}
            disabled={nextPaintZoom(props.zoom, 'out') === props.zoom}
            onClick={() => props.onZoom(nextPaintZoom(props.zoom, 'out'))}
          >
            <DrawnIcon name="zoom-out" icon={ZoomOut} />
          </button>
          <output className="sketch-zoom__value" aria-live="polite">
            {t('sketch.zoom.value', { percent: Math.round(props.zoom * 100) })}
          </output>
          <button
            type="button"
            className="button button--small button--icon"
            aria-label={t('sketch.zoom.in')}
            disabled={nextPaintZoom(props.zoom, 'in') === props.zoom}
            onClick={() => props.onZoom(nextPaintZoom(props.zoom, 'in'))}
          >
            <DrawnIcon name="zoom-in" icon={ZoomIn} />
          </button>
          <button
            type="button"
            className="button button--small paint-actions__fit"
            disabled={props.zoom === 1}
            onClick={() => props.onZoom(1)}
          >
            <DrawnIcon name="zoom-fit" icon={Maximize} />
            {t('paint.fit')}
          </button>
        </div>

        <button
          type="button"
          className="button button--small paint-actions__clear"
          disabled={!props.canClear}
          onClick={props.onClear}
        >
          <DrawnIcon name="clear" icon={Trash2} />
          {t('paint.clear.button')}
        </button>
      </div>
    </div>
  );
}
