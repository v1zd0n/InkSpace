import { announce } from '@ssb/a11y';
import { ExternalLink } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { paths } from '../paths';
import { AssistantSpeechSettings } from './assistant/AssistantSpeechSettings';
import { dockSections, type DockSide, useDock } from './dock/dockStore';
import type { EditorMode } from './editorMode';
import { editorSizes, sizePercent, useEditorPrefs } from './editorPrefs';
import { useTour } from './tour/tourSteps';

/** The ways of working the editor can open in, in the order of the dock. */
const startChoices: readonly EditorMode[] = ['paint', 'sketch', 'blocks'];
const sideChoices: readonly DockSide[] = ['right', 'left'];

/**
 * "Редактор" in the settings: how people like the editor itself, kept in this browser – how big
 * it is drawn, where it opens, on which side of the site its sections are, and whether the tools
 * say what they do – and, given the project, the way to the rest of the site's settings in
 * "Управление".
 */
export function EditorPrefsPanel({ projectId }: { projectId?: string | undefined }) {
  const { t, i18n } = useTranslation();
  const { size, start, hints, change } = useEditorPrefs();
  const sides = useDock((state) => state.sides);
  const moveAll = useDock((state) => state.moveAll);
  const name = useId();
  const hintsId = useId();
  const startHintId = useId();
  const allOn = (side: DockSide) => dockSections.every((section) => sides[section] === side);
  const percent = (value: number) => new Intl.NumberFormat(i18n.language).format(value);

  return (
    <div className="editor-prefs">
      <fieldset className="editor-prefs__group">
        <legend className="editor-prefs__legend">{t('editor.prefs.size.label')}</legend>
        <div className="editor-prefs__choices">
          {editorSizes.map((choice) => (
            <label key={choice} className="editor-prefs__choice">
              <input
                type="radio"
                name={`${name}-size`}
                className="editor-prefs__input"
                checked={size === choice}
                onChange={() => {
                  change({ size: choice });
                  announce(
                    t('editor.prefs.size.changed', { name: t(`editor.prefs.size.${choice}`) }),
                  );
                }}
              />
              <span className="editor-prefs__tile">
                {t(`editor.prefs.size.${choice}`)}
                <span className="editor-prefs__note">
                  {t('editor.prefs.size.percent', { percent: percent(sizePercent[choice]) })}
                </span>
              </span>
            </label>
          ))}
        </div>
        <p className="editor-prefs__hint">{t('editor.prefs.size.hint')}</p>
      </fieldset>

      <fieldset className="editor-prefs__group" aria-describedby={startHintId}>
        <legend className="editor-prefs__legend">{t('editor.prefs.start.label')}</legend>
        <div className="editor-prefs__choices">
          {startChoices.map((mode) => (
            <label key={mode} className="editor-prefs__choice">
              <input
                type="radio"
                name={`${name}-start`}
                className="editor-prefs__input"
                checked={start === mode}
                onChange={() => change({ start: mode })}
              />
              <span className="editor-prefs__tile">{t(`editor.dock.sections.${mode}`)}</span>
            </label>
          ))}
        </div>
        <p id={startHintId} className="editor-prefs__hint">
          {t('editor.prefs.start.hint')}
        </p>
      </fieldset>

      <fieldset className="editor-prefs__group">
        <legend className="editor-prefs__legend">{t('editor.prefs.side.label')}</legend>
        <div className="editor-prefs__choices">
          {sideChoices.map((side) => (
            <label key={side} className="editor-prefs__choice">
              <input
                type="radio"
                name={`${name}-side`}
                className="editor-prefs__input"
                checked={allOn(side)}
                onChange={() => {
                  moveAll(side);
                  announce(t(`editor.dock.movedAll.${side}`));
                }}
              />
              <span className="editor-prefs__tile">{t(`editor.prefs.side.${side}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="field__switch editor-prefs__switch">
        <input
          id={hintsId}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={hints}
          onChange={(event) => change({ hints: event.target.checked })}
        />
        <label htmlFor={hintsId} className="field__label">
          {t('editor.prefs.hints')}
        </label>
      </div>

      <button
        type="button"
        className="button editor-prefs__tour"
        onClick={() => useTour.getState().start()}
      >
        {t('editor.tour.again')}
      </button>

      <AssistantSpeechSettings />
      {projectId && (
        <div className="editor-prefs__more">
          <Link to={paths.manage(projectId)} className="button">
            <ExternalLink className="icon" aria-hidden="true" />
            {t('editor.prefs.more.link')}
          </Link>
          <p className="editor-prefs__hint">{t('editor.prefs.more.hint')}</p>
        </div>
      )}
    </div>
  );
}
