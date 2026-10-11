import {
  announce,
  checkContrast,
  fixContrast,
  hslToRgb,
  parseHex,
  rgbToHsl,
  toHex,
} from '@ssb/a11y';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { HexColorPicker } from 'react-colorful';
import { useTranslation } from 'react-i18next';

import { type KeyValueStorage, safeLocalStorage } from '../../utils/storage';
import { readRecentColours, rememberColour } from './recentColours';

/** The colour a picked colour is read against, for the contrast check. */
export interface ContrastPartner {
  /** The other colour, as #rrggbb. */
  readonly colour: string;
  /** What the picked colour is: text read on the partner, or the background under it. */
  readonly role: 'text' | 'background';
}

export interface ColourPickerProps {
  readonly label: string;
  readonly help?: string | undefined;
  /** Where the colour comes from when there is no value, e.g. a wider view. */
  readonly note?: string | undefined;
  /** A token reference ("token:primary"), a #rrggbb code, or undefined for the default. */
  readonly value: string | undefined;
  /** The colour that shows when there is no value (inherited or default), as #rrggbb. */
  readonly fallback: string;
  /** Theme colours offered first, as token references. */
  readonly themeColours: readonly string[];
  /** #rrggbb of a theme colour. */
  resolveToken(ref: string): string | undefined;
  /** Name of a theme colour, e.g. "Основен". */
  themeLabel(ref: string): string;
  /** Offer "Default", which removes the value. */
  readonly optional: boolean;
  /** Name of that choice when it means more than "Default", e.g. "Като в „Компютър“: Основен". */
  readonly defaultLabel?: string | undefined;
  readonly contrast?: ContrastPartner | undefined;
  /** A problem with the value reported from outside, shown under the picker. */
  readonly error?: string | null | undefined;
  onChange(value: string | undefined): void;
  /** Where recent colours are kept; localStorage by default. */
  readonly storage?: KeyValueStorage | null;
}

const customChoice = 'custom';

interface EyeDropperLike {
  open(): Promise<{ sRGBHex: string }>;
}
type EyeDropperConstructor = new () => EyeDropperLike;

/** The browser's EyeDropper API (Chrome, Edge); undefined elsewhere. */
function eyeDropperApi(): EyeDropperConstructor | undefined {
  return (globalThis as { EyeDropper?: EyeDropperConstructor }).EyeDropper;
}

/** A ratio rounded down to two decimals, so 4.497 never shows as a passing 4.5. */
export function formatRatio(ratio: number, language: string): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(
    Math.floor(ratio * 100) / 100,
  );
}

/** A whole-number colour channel; invalid input keeps the last valid colour. */
function ChannelField({
  label,
  value,
  min,
  max,
  onValid,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onValid(value: number): void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const errorId = `${id}-error`;
  const [draft, setDraft] = useState<string | null>(null);
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(null);
  }
  const error = draft === null ? null : t('colour.errors.range', { min, max });

  return (
    <div className="colour-code">
      <label htmlFor={id} className="colour-code__label">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        className="field__input colour-code__input"
        min={min}
        max={max}
        step={1}
        value={draft ?? String(value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          const raw = event.target.value;
          const number = Number(raw);
          if (raw.trim() !== '' && Number.isInteger(number) && number >= min && number <= max) {
            setDraft(null);
            onValid(number);
          } else {
            if (draft === null) announce(t('colour.errors.range', { min, max }));
            setDraft(raw);
          }
        }}
      />
      {error && (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}

/** The custom colour: picker area, hex, RGB and HSL fields that stay in sync, and an eyedropper. */
function CustomColour({
  hex,
  onChange,
  onDone,
}: {
  hex: string;
  onChange(hex: string): void;
  /** The colour is chosen (end of a drag, eyedropper, focus left): remember it. */
  onDone(hex: string): void;
}) {
  const { t } = useTranslation();
  const hexId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [shown, setShown] = useState(hex);
  if (shown !== hex) {
    setShown(hex);
    setDraft(null);
  }
  const rgb = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
  const hsl = rgbToHsl(rgb);
  const EyeDropper = eyeDropperApi();

  // react-colorful names its sliders in English; give them names in the studio language.
  useLayoutEffect(() => {
    const root = pickerRef.current;
    const area = root?.querySelector('.react-colorful__saturation [role="slider"]');
    const hue = root?.querySelector('.react-colorful__hue [role="slider"]');
    area?.setAttribute('aria-label', t('colour.area'));
    area?.setAttribute('aria-valuetext', t('colour.areaValue', { hex }));
    hue?.setAttribute('aria-label', t('colour.hue'));
    hue?.setAttribute('aria-valuetext', t('colour.hueValue', { degrees: Math.round(hsl.h) }));
  });

  // When focus leaves the own colour, it is chosen: remember it among the recent colours.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const leave = (event: FocusEvent) => {
      if (!(event.relatedTarget instanceof Node && container.contains(event.relatedTarget))) {
        onDone(hex);
      }
    };
    container.addEventListener('focusout', leave);
    return () => container.removeEventListener('focusout', leave);
  }, [hex, onDone]);

  const setRgb = (channel: 'r' | 'g' | 'b', value: number) =>
    onChange(toHex({ ...rgb, [channel]: value }));
  const setHsl = (channel: 'h' | 's' | 'l', value: number) =>
    onChange(toHex(hslToRgb({ ...hsl, [channel]: value })));

  return (
    <div ref={containerRef} className="colour-custom">
      <div ref={pickerRef} className="colour-custom__picker">
        <HexColorPicker color={hex} onChange={onChange} onChangeEnd={onDone} />
      </div>
      <div className="colour-code">
        <label htmlFor={hexId} className="colour-code__label">
          {t('colour.hex')}
        </label>
        <p id={`${hexId}-help`} className="field__hint">
          {t('colour.hexHelp')}
        </p>
        <input
          id={hexId}
          type="text"
          className="field__input"
          autoComplete="off"
          spellCheck={false}
          value={draft ?? hex}
          aria-invalid={draft === null ? undefined : true}
          aria-describedby={draft === null ? `${hexId}-help` : `${hexId}-help ${hexId}-error`}
          onChange={(event) => {
            const raw = event.target.value;
            const parsed = parseHex(raw);
            if (parsed) {
              setDraft(null);
              onChange(toHex(parsed));
            } else {
              if (draft === null) announce(t('colour.errors.hex'));
              setDraft(raw);
            }
          }}
        />
        {draft !== null && (
          <p id={`${hexId}-error`} className="field__error">
            {t('colour.errors.hex')}
          </p>
        )}
      </div>
      <fieldset className="colour-codes">
        <legend className="colour-code__label">{t('colour.rgb')}</legend>
        <ChannelField
          label={t('colour.red')}
          value={rgb.r}
          min={0}
          max={255}
          onValid={(value) => setRgb('r', value)}
        />
        <ChannelField
          label={t('colour.green')}
          value={rgb.g}
          min={0}
          max={255}
          onValid={(value) => setRgb('g', value)}
        />
        <ChannelField
          label={t('colour.blue')}
          value={rgb.b}
          min={0}
          max={255}
          onValid={(value) => setRgb('b', value)}
        />
      </fieldset>
      <fieldset className="colour-codes">
        <legend className="colour-code__label">{t('colour.hsl')}</legend>
        <ChannelField
          label={t('colour.hueDegrees')}
          value={Math.round(hsl.h)}
          min={0}
          max={360}
          onValid={(value) => setHsl('h', value)}
        />
        <ChannelField
          label={t('colour.saturation')}
          value={Math.round(hsl.s)}
          min={0}
          max={100}
          onValid={(value) => setHsl('s', value)}
        />
        <ChannelField
          label={t('colour.lightness')}
          value={Math.round(hsl.l)}
          min={0}
          max={100}
          onValid={(value) => setHsl('l', value)}
        />
      </fieldset>
      {EyeDropper && (
        <button
          type="button"
          className="button"
          onClick={() => {
            new EyeDropper()
              .open()
              .then(({ sRGBHex }) => {
                const picked = parseHex(sRGBHex);
                if (!picked) return;
                onChange(toHex(picked));
                onDone(toHex(picked));
              })
              // Escape closes the eyedropper without a colour; nothing changes.
              .catch(() => undefined);
          }}
        >
          {t('colour.eyedropper')}
        </button>
      )}
    </div>
  );
}

/**
 * Picks a colour: theme colours first, then recent colours, then an own colour with a picker
 * area and hex, RGB and HSL fields. All choices are native radio buttons, so arrow keys move
 * between them. When a partner colour is given, the contrast is shown in words with a button
 * that fixes it.
 */
export function ColourPicker({
  label,
  help,
  note,
  value,
  fallback,
  themeColours,
  resolveToken,
  themeLabel,
  optional,
  defaultLabel,
  contrast,
  error,
  onChange,
  storage,
}: ColourPickerProps) {
  const { t, i18n } = useTranslation();
  const name = useId();
  const helpId = `${name}-help`;
  const noteId = `${name}-note`;
  const contrastId = `${name}-contrast`;
  const errorId = `${name}-error`;
  const store = storage === undefined ? safeLocalStorage() : storage;
  const [recent, setRecent] = useState(() => readRecentColours(store));

  const isCode = value !== undefined && parseHex(value) !== null;
  const ownByDefault = (next: string | undefined) =>
    next !== undefined && parseHex(next) !== null && !recent.includes(next);
  const [custom, setCustom] = useState(() => ownByDefault(value));
  // Changes this picker made keep the own colour open; changes from elsewhere (undo) do not.
  const [emitted, setEmitted] = useState(value);
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    if (value !== emitted) setCustom(ownByDefault(value));
  }

  const current =
    (value === undefined ? undefined : (resolveToken(value) ?? (isCode ? value : undefined))) ??
    fallback;
  const choice = custom
    ? customChoice
    : value === undefined
      ? ''
      : themeColours.includes(value) || recent.includes(value)
        ? value
        : customChoice;

  const emit = (next: string | undefined) => {
    setEmitted(next);
    onChange(next);
  };
  const remember = (hex: string) => setRecent(rememberColour(hex, store));
  const select = (next: string) => {
    if (next === customChoice) {
      setCustom(true);
      return;
    }
    setCustom(false);
    emit(next === '' ? undefined : next);
  };

  const check = contrast ? checkContrast(current, contrast.colour) : null;
  const ratio = check ? formatRatio(check.ratio, i18n.language) : '';
  const level = !check ? null : check.normalText ? 'pass' : check.largeText ? 'large' : 'fail';
  const failing = check ? !check.normalText : false;
  const wasFailing = useRef(failing);
  useEffect(() => {
    // Said once when a change makes the text hard to read, not on every change.
    if (failing && !wasFailing.current) announce(t('colour.contrast.nowFailing', { ratio }));
    wasFailing.current = failing;
  }, [failing, ratio, t]);

  const fix = () => {
    if (!contrast) return;
    const fixed = fixContrast(current, contrast.colour);
    if (!fixed) return;
    setCustom(true);
    emit(fixed);
    remember(fixed);
    announce(
      t('colour.contrast.fixed', {
        ratio: formatRatio(checkContrast(fixed, contrast.colour).ratio, i18n.language),
      }),
    );
  };

  const option = (optionValue: string, text: string, swatch: string | undefined) => (
    <label key={optionValue || 'default'} className="colour-option">
      <input
        type="radio"
        name={name}
        value={optionValue}
        checked={choice === optionValue}
        onChange={() => select(optionValue)}
        className="colour-option__input"
      />
      <span
        className="colour-option__swatch"
        style={swatch ? { backgroundColor: swatch } : undefined}
        aria-hidden="true"
      />
      <span className="colour-option__name">{text}</span>
    </label>
  );

  const describedBy =
    [help && helpId, note && noteId, check && contrastId, error && errorId]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <fieldset className="colour-picker" aria-describedby={describedBy}>
      <legend className="field__label">{label}</legend>
      {help && (
        <p id={helpId} className="field__hint">
          {help}
        </p>
      )}
      {note && (
        <p id={noteId} className="field__note">
          {note}
        </p>
      )}
      <div className="colour-picker__options">
        {optional && option('', defaultLabel ?? t('colour.default'), fallback)}
        {themeColours.length > 0 && (
          <fieldset className="colour-picker__group">
            <legend className="colour-picker__legend">{t('colour.theme')}</legend>
            {themeColours.map((ref) => option(ref, themeLabel(ref), resolveToken(ref)))}
          </fieldset>
        )}
        {recent.length > 0 && (
          <fieldset className="colour-picker__group">
            <legend className="colour-picker__legend">{t('colour.recent')}</legend>
            {recent.map((hex) => option(hex, hex, hex))}
          </fieldset>
        )}
        {option(customChoice, t('colour.custom'), isCode ? current : undefined)}
      </div>
      {choice === customChoice && (
        <CustomColour
          hex={toHex(parseHex(current) ?? { r: 0, g: 0, b: 0 })}
          onChange={emit}
          onDone={remember}
        />
      )}
      {check && level && (
        <div className="colour-contrast">
          <p
            id={contrastId}
            className={`colour-contrast__result colour-contrast__result--${level}`}
          >
            {t(
              contrast?.role === 'background'
                ? 'colour.contrast.againstText'
                : 'colour.contrast.againstBackground',
            )}{' '}
            {t(`colour.contrast.${level}`, { ratio })}
          </p>
          {!check.normalText && (
            <button type="button" className="button" onClick={fix}>
              {t('colour.contrast.fix')}
            </button>
          )}
        </div>
      )}
      {error && (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
    </fieldset>
  );
}
