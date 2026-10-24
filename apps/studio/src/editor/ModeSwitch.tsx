import { announce } from '@ssb/a11y';
import { LayoutTemplate, Palette, PenLine } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { toolPicture } from '../paint/toolArt';
import { type EditorMode, editorModes } from './editorMode';

const icons = { blocks: LayoutTemplate, sketch: PenLine, paint: Palette } as const;

/**
 * The editor's modes as native radio buttons, so the arrow keys move between them. The new mode
 * says what it is for, since the whole workspace changes with it.
 */
export function ModeSwitch({
  mode,
  modes = editorModes,
  onChange,
}: {
  mode: EditorMode;
  modes?: readonly EditorMode[];
  onChange(mode: EditorMode): void;
}) {
  const { t } = useTranslation();
  const groupName = useId();

  return (
    <fieldset className="segmented mode-switch">
      <legend className="visually-hidden">{t('editor.mode.label')}</legend>
      {modes.map((option) => {
        const Icon = icons[option];
        const picture = toolPicture(`mode-${option}`);
        return (
          <label key={option} className="segmented__option">
            <input
              type="radio"
              name={groupName}
              value={option}
              checked={mode === option}
              onChange={() => {
                onChange(option);
                announce(t(`editor.mode.announce.${option}`));
              }}
              className="segmented__input"
            />
            <span className="segmented__label">
              {picture ? (
                <img className="mode-switch__picture" src={picture} alt="" />
              ) : (
                <Icon className="icon" aria-hidden="true" />
              )}
              {t(`editor.mode.${option}`)}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
