import { nextZoom } from '@ssb/sketch';
import {
  Eraser,
  Hand,
  Maximize,
  MousePointer2,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
  WandSparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { type SketchTool, sketchTools } from './SketchBoard';
import { DrawnIcon } from '../art/DrawnIcon';
import { useEditorPrefs } from '../editor/editorPrefs';

/** The sign of each sketch tool (also in the notebook "Опиши страницата"). */
export const sketchToolIcons = {
  pen: Pencil,
  gesture: WandSparkles,
  eraser: Eraser,
  select: MousePointer2,
  hand: Hand,
} as const;

interface SketchToolbarProps {
  /** The tools offered (a guest of a room has no gestures, which change the page). */
  tools?: readonly SketchTool[];
  tool: SketchTool;
  onTool(tool: SketchTool): void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo(): void;
  onRedo(): void;
  zoom: number;
  onZoom(zoom: number): void;
  tremor: boolean;
  onTremor(on: boolean): void;
  /** The drawing turns into blocks by itself when the pen rests (where it can). */
  live?: boolean;
  onLive?(on: boolean): void;
  canClear: boolean;
  onClear(): void;
  showGroups?: boolean;
  onShowGroups?(on: boolean): void;
}

/**
 * Tools of the canvas. The tool choice is a group of native radio buttons (arrow keys move
 * between them); undo and redo stay focusable when there is nothing to do and say so.
 */
export function SketchToolbar(props: SketchToolbarProps) {
  const { t } = useTranslation();
  const groupName = useId();
  const tremorId = useId();
  const groupsId = useId();
  const liveId = useId();
  const hintId = useId();
  const hints = useEditorPrefs((state) => state.hints);

  return (
    <div className="sketch-toolbar">
      <fieldset className="segmented" aria-describedby={hints ? hintId : undefined}>
        <legend className="visually-hidden">{t('sketch.tools.label')}</legend>
        {(props.tools ?? sketchTools).map((tool) => {
          const Icon = sketchToolIcons[tool];
          return (
            <label key={tool} className="segmented__option">
              <input
                type="radio"
                name={groupName}
                value={tool}
                checked={props.tool === tool}
                onChange={() => props.onTool(tool)}
                className="segmented__input"
              />
              <span className="segmented__label">
                <DrawnIcon name={`sketch-${tool}`} icon={Icon} size="large" />
                {t(`sketch.tools.${tool}`)}
              </span>
            </label>
          );
        })}
      </fieldset>
      {/* What the chosen tool does, in a sentence (said when the tool changes). */}
      {hints && (
        <p id={hintId} className="sketch-toolbar__hint" aria-live="polite">
          {t(`sketch.tools.hints.${props.tool}`)}
        </p>
      )}

      <div role="group" aria-label={t('sketch.history')} className="button-group">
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

      <div role="group" aria-label={t('sketch.zoom.label')} className="sketch-zoom">
        <button
          type="button"
          className="button button--small button--icon"
          aria-label={t('sketch.zoom.out')}
          disabled={nextZoom(props.zoom, 'out') === props.zoom}
          onClick={() => props.onZoom(nextZoom(props.zoom, 'out'))}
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
          disabled={nextZoom(props.zoom, 'in') === props.zoom}
          onClick={() => props.onZoom(nextZoom(props.zoom, 'in'))}
        >
          <DrawnIcon name="zoom-in" icon={ZoomIn} />
        </button>
        <button
          type="button"
          className="button button--small"
          disabled={props.zoom === 1}
          onClick={() => props.onZoom(1)}
        >
          <DrawnIcon name="zoom-fit" icon={Maximize} />
          {t('sketch.zoom.fit')}
        </button>
      </div>

      <div className="field__switch sketch-tremor">
        <input
          id={tremorId}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={props.tremor}
          onChange={(event) => props.onTremor(event.target.checked)}
        />
        <label htmlFor={tremorId} className="field__label">
          {t('sketch.tremor')}
        </label>
      </div>

      {props.onLive && (
        <div className="field__switch sketch-tremor">
          <input
            id={liveId}
            type="checkbox"
            role="switch"
            className="field__switch-input"
            checked={props.live ?? false}
            onChange={(event) => props.onLive?.(event.target.checked)}
          />
          <label htmlFor={liveId} className="field__label">
            {t('sketch.live.toggle')}
          </label>
        </div>
      )}

      {props.onShowGroups && (
        <div className="field__switch sketch-tremor">
          <input
            id={groupsId}
            type="checkbox"
            role="switch"
            className="field__switch-input"
            checked={props.showGroups ?? false}
            onChange={(event) => props.onShowGroups?.(event.target.checked)}
          />
          <label htmlFor={groupsId} className="field__label">
            {t('sketch.groups.toggle')}
          </label>
        </div>
      )}

      <button
        type="button"
        className="button button--small button--ghost sketch-toolbar__clear"
        disabled={!props.canClear}
        onClick={props.onClear}
      >
        <DrawnIcon name="clear" icon={Trash2} />
        {t('sketch.clear.button')}
      </button>
    </div>
  );
}
