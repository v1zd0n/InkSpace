import { announce } from '@ssb/a11y';
import { textFonts } from '@ssb/blocks';
import {
  type ColorTokenName,
  colorTokenNames,
  type DesignTokens,
  type FontTokenName,
  fontTokenNames,
  type TokensPatch,
} from '@ssb/schema';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { ColourPicker, formatRatio } from '../../components/colour/ColourPicker';
import { HelpLink } from '../../help/HelpLink';
import { useEditorStore } from '../editorStore';
import { useSettledAnnouncer } from '../useSettledAnnouncer';
import {
  checkPairs,
  contrastLevel,
  contrastPartner,
  matchingPreset,
  presetIds,
  presets,
  radiusOptions,
  spacingOptions,
} from './themes';

const systemFonts = textFonts.filter((font) => !font.webFont);
const webFonts = textFonts.filter((font) => font.webFont);

function PresetButton({
  id,
  current,
  onApply,
}: {
  id: (typeof presetIds)[number];
  current: boolean;
  onApply(): void;
}) {
  const { t } = useTranslation();
  const nameId = useId();
  const descriptionId = useId();
  const colours = presets[id].colors;
  return (
    <button
      type="button"
      className="theme-preset"
      aria-pressed={current}
      aria-labelledby={nameId}
      aria-describedby={descriptionId}
      onClick={onApply}
    >
      <span className="theme-preset__swatches" aria-hidden="true">
        {colorTokenNames.map((name) => (
          <span
            key={name}
            className="theme-preset__swatch"
            style={{ backgroundColor: colours[name] }}
          />
        ))}
      </span>
      <span id={nameId} className="theme-preset__name">
        {t(`editor.theme.presetNames.${id}`)}
      </span>
      <span id={descriptionId} className="theme-preset__description">
        {t(`editor.theme.presetDescriptions.${id}`)}
      </span>
    </button>
  );
}

function ColourToken({
  name,
  tokens,
  onChange,
}: {
  name: ColorTokenName;
  tokens: DesignTokens;
  onChange(hex: string): void;
}) {
  const { t } = useTranslation();
  const hex = tokens.colors[name];
  const label = t(`editor.theme.colourNames.${name}`);
  return (
    <details className="theme-colour">
      <summary className="theme-colour__summary">
        <span
          className="theme-colour__swatch"
          style={{ backgroundColor: hex }}
          aria-hidden="true"
        />
        {t('editor.theme.colourSummary', { name: label, hex })}
      </summary>
      <ColourPicker
        label={label}
        help={t(`editor.theme.colourHelp.${name}`)}
        value={hex}
        fallback={hex}
        themeColours={[]}
        resolveToken={() => undefined}
        themeLabel={(ref) => ref}
        optional={false}
        contrast={contrastPartner(tokens, name)}
        onChange={(next) => {
          if (next) onChange(next);
        }}
      />
    </details>
  );
}

/**
 * The theme of the whole site: ready-made themes, the five colours (each with its contrast),
 * how readable each colour pair is, the fonts, the spacing and the corner radius. Every change
 * is one site operation (updateTokens), one undo step, and shows in the preview at once.
 */
export function ThemePanel() {
  const { t, i18n } = useTranslation();
  const tokens = useEditorStore((state) => state.site?.tokens);
  const applySite = useEditorStore((state) => state.applySite);
  const sayChange = useSettledAnnouncer();
  const ids = {
    presets: useId(),
    colours: useId(),
    contrast: useId(),
    fonts: useId(),
    layout: useId(),
    spacing: useId(),
    radius: useId(),
    heading: useId(),
    body: useId(),
  };
  if (!tokens) return null;

  const change = (patch: TokensPatch, label: string, group?: string) =>
    applySite([{ type: 'updateTokens', patch }], label, group === undefined ? {} : { group });
  /** "Шрифт за заглавията на сайта: Lora." once a choice settles. */
  const sayChoice = (field: string, value: string) =>
    sayChange(t('editor.announce.themeChanged', { field, value }));
  const current = matchingPreset(tokens);
  const spacing = spacingOptions.find(({ unit }) => unit === tokens.spacing.unit);
  const radius = radiusOptions.find(
    ({ radii }) => JSON.stringify(radii) === JSON.stringify(tokens.radii),
  );

  const fontField = (part: FontTokenName) => (
    <div className="field" key={part}>
      <label htmlFor={ids[part]} className="field__label">
        {t(`editor.theme.fontFor.${part}`)}
      </label>
      <select
        id={ids[part]}
        className="field__input"
        value={tokens.fonts[part]}
        onChange={(event) => {
          const font = [...systemFonts, ...webFonts].find(({ id }) => id === event.target.value);
          change(
            { fonts: { [part]: event.target.value } },
            t('editor.theme.history.font', { name: t(`editor.theme.fontFor.${part}`) }),
          );
          sayChoice(t(`editor.theme.fontFor.${part}`), font?.name ?? event.target.value);
        }}
      >
        <optgroup label={t('editor.theme.fontGroups.system')}>
          {systemFonts.map((font) => (
            <option key={font.id} value={font.id}>
              {font.name}
            </option>
          ))}
        </optgroup>
        <optgroup label={t('editor.theme.fontGroups.web')}>
          {webFonts.map((font) => (
            <option key={font.id} value={font.id}>
              {font.name}
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );

  return (
    <div className="theme">
      <p className="properties__help">
        <HelpLink article="theme" />
      </p>
      <div role="group" aria-labelledby={ids.presets} className="properties__group">
        <h3 id={ids.presets} className="properties__title">
          {t('editor.theme.presets')}
        </h3>
        <p className="properties__scope">{t('editor.theme.presetsHelp')}</p>
        <div className="theme__presets">
          {presetIds.map((id) => (
            <PresetButton
              key={id}
              id={id}
              current={current === id}
              onApply={() => {
                if (current === id) return;
                const name = t(`editor.theme.presetNames.${id}`);
                change({ ...presets[id] }, t('editor.theme.history.preset', { name }));
                announce(t('editor.theme.applied', { name }));
              }}
            />
          ))}
        </div>
      </div>

      <div role="group" aria-labelledby={ids.colours} className="properties__group">
        <h3 id={ids.colours} className="properties__title">
          {t('editor.theme.colours')}
        </h3>
        {colorTokenNames.map((name) => (
          <ColourToken
            key={name}
            name={name}
            tokens={tokens}
            onChange={(hex) => {
              change(
                { colors: { [name]: hex } },
                t('editor.theme.history.colour', { name: t(`editor.theme.colourNames.${name}`) }),
                `tokens:colors.${name}`,
              );
              sayChoice(t(`editor.theme.colourNames.${name}`), hex);
            }}
          />
        ))}
      </div>

      <div role="group" aria-labelledby={ids.contrast} className="properties__group">
        <h3 id={ids.contrast} className="properties__title">
          {t('editor.theme.contrast')}
        </h3>
        <p className="properties__scope">{t('editor.theme.contrastHelp')}</p>
        <ul className="theme__pairs">
          {checkPairs(tokens).map(({ id, check }) => {
            const level = contrastLevel(check);
            return (
              <li key={id} className="theme__pair" data-level={level}>
                {t('editor.theme.pairLine', {
                  pair: t(`editor.theme.pairs.${id}`),
                  result: t(`editor.theme.pairResult.${level}`, {
                    ratio: formatRatio(check.ratio, i18n.language),
                  }),
                })}
              </li>
            );
          })}
        </ul>
      </div>

      <div role="group" aria-labelledby={ids.fonts} className="properties__group">
        <h3 id={ids.fonts} className="properties__title">
          {t('editor.theme.fonts')}
        </h3>
        <p className="properties__scope">{t('editor.theme.fontsHelp')}</p>
        {fontTokenNames.map(fontField)}
      </div>

      <div role="group" aria-labelledby={ids.layout} className="properties__group">
        <h3 id={ids.layout} className="properties__title">
          {t('editor.theme.layout')}
        </h3>
        <div className="field">
          <label htmlFor={ids.spacing} className="field__label">
            {t('editor.theme.spacing')}
          </label>
          <select
            id={ids.spacing}
            className="field__input"
            value={spacing?.id ?? 'custom'}
            onChange={(event) => {
              const option = spacingOptions.find(({ id }) => id === event.target.value);
              if (!option) return;
              change({ spacing: { unit: option.unit } }, t('editor.theme.history.spacing'));
              sayChoice(t('editor.theme.spacing'), t(`editor.theme.spacingOptions.${option.id}`));
            }}
          >
            {spacingOptions.map(({ id }) => (
              <option key={id} value={id}>
                {t(`editor.theme.spacingOptions.${id}`)}
              </option>
            ))}
            {!spacing && (
              <option value="custom">
                {t('editor.theme.custom', { value: `${tokens.spacing.unit} rem` })}
              </option>
            )}
          </select>
        </div>
        <div className="field">
          <label htmlFor={ids.radius} className="field__label">
            {t('editor.theme.radius')}
          </label>
          <select
            id={ids.radius}
            className="field__input"
            value={radius?.id ?? 'custom'}
            onChange={(event) => {
              const option = radiusOptions.find(({ id }) => id === event.target.value);
              if (!option) return;
              change({ radii: { ...option.radii } }, t('editor.theme.history.radius'));
              sayChoice(t('editor.theme.radius'), t(`editor.theme.radiusOptions.${option.id}`));
            }}
          >
            {radiusOptions.map(({ id }) => (
              <option key={id} value={id}>
                {t(`editor.theme.radiusOptions.${id}`)}
              </option>
            ))}
            {!radius && (
              <option value="custom">
                {t('editor.theme.custom', {
                  value: `${tokens.radii.sm}/${tokens.radii.md}/${tokens.radii.lg} px`,
                })}
              </option>
            )}
          </select>
        </div>
      </div>
    </div>
  );
}
