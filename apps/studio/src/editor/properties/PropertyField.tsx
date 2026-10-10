import { announce } from '@ssb/a11y';
import { type ChangeEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ColourPicker, type ContrastPartner } from '../../components/colour/ColourPicker';
import type { FieldSpec } from './controls';
import { type PropertyControl, propertyControl } from './customControls';
import { checkField, type FieldProblem, inputText, parseInput, sameValue } from './fieldValues';

/** Texts of the fields: from the block definition for props, from the translations for styles. */
export interface FieldTexts {
  label(field: FieldSpec): string;
  help(field: FieldSpec): string | undefined;
  /** Name of a value to choose: an enum value or a token reference such as "token:primary". */
  option(field: FieldSpec, value: string): string;
  /** Name of the empty choice of an optional field; "Default" when not given. */
  defaultOption?(field: FieldSpec): string;
}

/** What colour fields need from the page: theme colours and the colours around the block. */
export interface FieldColours {
  /** #rrggbb of a theme colour reference. */
  resolve(ref: string): string | undefined;
  /** The colour that shows when the field has no value of its own. */
  fallback(field: FieldSpec): string;
  /** The colour this one is read against, for the contrast check. */
  partner(field: FieldSpec): ContrastPartner | undefined;
}

export interface PropertyFieldProps {
  readonly field: FieldSpec;
  readonly value: unknown;
  readonly texts: FieldTexts;
  readonly colours?: FieldColours | undefined;
  /** Where the value comes from when the field has none of its own, e.g. a wider view. */
  readonly note?: string | undefined;
  /** Removes the field's own value, so the inherited one applies again. */
  readonly reset?: { readonly label: string; onReset(): FieldProblem | null } | undefined;
  /** Changes the page; returns the problem when the value could not be applied. */
  onCommit(value: unknown): FieldProblem | null;
}

function useProblemText() {
  const { t } = useTranslation();
  return (problem: FieldProblem) =>
    `${t(`editor.properties.errors.${problem.code}`, {
      count: problem.count,
      min: problem.min,
      max: problem.max,
    })} ${t('editor.properties.notApplied')}`;
}

/**
 * What a field shows while people type. Valid values change the page at once; an invalid value
 * stays in the field with an error next to it, and the page keeps the last valid value.
 */
function useFieldState({ field, value, onCommit }: PropertyFieldProps) {
  const problemText = useProblemText();
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<FieldProblem | null>(null);
  const [shown, setShown] = useState(value);
  // A new value from elsewhere (undo, another view) replaces what was typed.
  if (!sameValue(shown, value)) {
    setShown(value);
    setDraft(null);
    setProblem(null);
  }

  const commit = (next: unknown, raw: string | null) => {
    const found = sameValue(next, value) ? null : (checkField(field, next) ?? onCommit(next));
    setDraft(found ? raw : null);
    // Said once when a new kind of problem appears, not after every key.
    if (found && found.code !== problem?.code) announce(problemText(found));
    setProblem(found);
  };

  return {
    /** What was typed but not applied, if anything. */
    draft,
    text: draft ?? inputText(value),
    error: problem ? problemText(problem) : null,
    commit,
    change: (raw: string) => commit(parseInput(field, raw), raw),
  };
}

/** Ids of a field's control, help, note and error, and the aria-describedby that links them. */
function useFieldIds(help: string | undefined, error: string | null, note?: string) {
  const id = useId();
  const helpId = `${id}-help`;
  const noteId = `${id}-note`;
  const errorId = `${id}-error`;
  const describedBy =
    [help && helpId, note && noteId, error && errorId].filter(Boolean).join(' ') || undefined;
  return { id, helpId, noteId, errorId, describedBy };
}

function Help({ id, text }: { id: string; text: string | undefined }) {
  return text ? (
    <p id={id} className="field__hint">
      {text}
    </p>
  ) : null;
}

function ErrorText({ id, text }: { id: string; text: string | null }) {
  return text ? (
    <p id={id} className="field__error">
      {text}
    </p>
  ) : null;
}

/**
 * Under a control: where an inherited value comes from, the button that resets the field's own
 * value (focus then goes back to the control, since the button disappears) and the error.
 */
function FieldFooter({
  ids,
  note,
  reset,
  error,
  focusControl = () => document.getElementById(ids.id)?.focus(),
}: {
  ids: { noteId: string; errorId: string; id: string };
  note: string | undefined;
  reset: PropertyFieldProps['reset'];
  error: string | null;
  focusControl?: () => void;
}) {
  return (
    <>
      {note && (
        <p id={ids.noteId} className="field__note">
          {note}
        </p>
      )}
      {reset && (
        <button
          type="button"
          className="button button--small field__reset"
          onClick={() => {
            if (!reset.onReset()) focusControl();
          }}
        >
          {reset.label}
        </button>
      )}
      <ErrorText id={ids.errorId} text={error} />
    </>
  );
}

/** Text, text area, link and image address fields. */
function TextControl(props: PropertyFieldProps) {
  const { field, texts } = props;
  const state = useFieldState(props);
  const help = texts.help(field);
  const ids = useFieldIds(help, state.error, props.note);
  const common = {
    id: ids.id,
    className: 'field__input',
    value: state.text,
    'aria-invalid': state.error ? true : undefined,
    'aria-describedby': ids.describedBy,
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      state.change(event.target.value),
  };
  const address = field.kind === 'url' || field.kind === 'image';

  return (
    <div className="field">
      <label htmlFor={ids.id} className="field__label">
        {texts.label(field)}
      </label>
      <Help id={ids.helpId} text={help} />
      {field.kind === 'textarea' ? (
        <textarea {...common} rows={4} />
      ) : (
        <input
          {...common}
          type="text"
          autoComplete="off"
          inputMode={address ? 'url' : undefined}
          spellCheck={address ? false : undefined}
        />
      )}
      <FieldFooter ids={ids} note={props.note} reset={props.reset} error={state.error} />
    </div>
  );
}

/** A number field, with a slider next to it when the number has both limits. */
function NumberControl(props: PropertyFieldProps) {
  const { field, value, texts } = props;
  const { t } = useTranslation();
  const state = useFieldState(props);
  const help = texts.help(field);
  const ids = useFieldIds(help, state.error, props.note);
  const label = texts.label(field);
  const step = field.step ?? 'any';

  return (
    <div className="field">
      <label htmlFor={ids.id} className="field__label">
        {label}
      </label>
      <Help id={ids.helpId} text={help} />
      <div className="field__number">
        <input
          id={ids.id}
          type="number"
          className="field__input field__input--number"
          inputMode={field.step === 1 ? 'numeric' : 'decimal'}
          min={field.min}
          max={field.max}
          step={step}
          value={state.text}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={ids.describedBy}
          onChange={(event) => state.change(event.target.value)}
        />
        {field.slider && (
          <input
            type="range"
            className="field__slider"
            min={field.min}
            max={field.max}
            step={step}
            value={typeof value === 'number' ? value : field.min}
            aria-label={t('editor.properties.slider', { label })}
            aria-describedby={ids.describedBy}
            onChange={(event) => state.change(event.target.value)}
          />
        )}
      </div>
      <FieldFooter ids={ids} note={props.note} reset={props.reset} error={state.error} />
    </div>
  );
}

/** Enums and design tokens: a native select. Optional values can go back to the default. */
function SelectControl(props: PropertyFieldProps) {
  const { field, value, texts } = props;
  const { t } = useTranslation();
  const state = useFieldState(props);
  const help = texts.help(field);
  const ids = useFieldIds(help, state.error, props.note);

  return (
    <div className="field">
      <label htmlFor={ids.id} className="field__label">
        {texts.label(field)}
      </label>
      <Help id={ids.helpId} text={help} />
      <select
        id={ids.id}
        className="field__input"
        value={inputText(value)}
        aria-invalid={state.error ? true : undefined}
        aria-describedby={ids.describedBy}
        onChange={(event) => state.change(event.target.value)}
      >
        {field.optional && (
          <option value="">{texts.defaultOption?.(field) ?? t('editor.properties.default')}</option>
        )}
        {field.options?.map((option) => (
          <option key={option} value={option}>
            {texts.option(field, option)}
          </option>
        ))}
      </select>
      <FieldFooter ids={ids} note={props.note} reset={props.reset} error={state.error} />
    </div>
  );
}

/** Booleans: a checkbox with the switch role, so screen readers say "on" and "off". */
function SwitchControl(props: PropertyFieldProps) {
  const { field, value, texts } = props;
  const state = useFieldState(props);
  const help = texts.help(field);
  const ids = useFieldIds(help, state.error, props.note);

  return (
    <div className="field">
      <div className="field__switch">
        <input
          id={ids.id}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={value === true}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={ids.describedBy}
          onChange={(event) => state.commit(event.target.checked, null)}
        />
        <label htmlFor={ids.id} className="field__label">
          {texts.label(field)}
        </label>
      </div>
      <Help id={ids.helpId} text={help} />
      <FieldFooter ids={ids} note={props.note} reset={props.reset} error={state.error} />
    </div>
  );
}

/** Colours: the colour picker with theme colours, recent colours, an own colour and contrast. */
function ColourControl(props: PropertyFieldProps) {
  const { field, value, texts, colours } = props;
  const state = useFieldState(props);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const ids = useFieldIds(undefined, null);
  return (
    <div ref={wrapperRef} className="field">
      <ColourPicker
        label={texts.label(field)}
        help={texts.help(field)}
        note={props.note}
        value={typeof value === 'string' ? value : undefined}
        fallback={colours?.fallback(field) ?? '#000000'}
        defaultLabel={texts.defaultOption?.(field)}
        themeColours={field.options ?? []}
        resolveToken={(ref) => colours?.resolve(ref)}
        themeLabel={(ref) => texts.option(field, ref)}
        optional={field.optional}
        contrast={colours?.partner(field)}
        error={state.error}
        onChange={(next) => state.commit(next, null)}
      />
      <FieldFooter
        ids={ids}
        note={undefined}
        reset={props.reset}
        error={null}
        focusControl={() =>
          wrapperRef.current
            ?.querySelector<HTMLInputElement>('input[type="radio"]:checked')
            ?.focus()
        }
      />
    </div>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A copy of an object with one value changed; undefined leaves the key out. */
function withValue(object: Record<string, unknown>, key: string, value: unknown) {
  const copy = { ...object };
  if (value === undefined) delete copy[key];
  else copy[key] = value;
  return copy;
}

/** Nested objects: a fieldset whose legend names the group. */
function FieldsetControl({ field, value, texts, colours, onCommit }: PropertyFieldProps) {
  const helpId = useId();
  const help = texts.help(field);
  const object = isRecord(value) ? value : {};

  return (
    <fieldset className="field-group" aria-describedby={help ? helpId : undefined}>
      <legend className="field__label">{texts.label(field)}</legend>
      {help && (
        <p id={helpId} className="field__hint">
          {help}
        </p>
      )}
      {field.fields?.map((child) => (
        <PropertyField
          key={child.name}
          field={child}
          value={object[child.name]}
          texts={texts}
          colours={colours}
          onCommit={(next) => onCommit(withValue(object, child.name, next))}
        />
      ))}
    </fieldset>
  );
}

/** A control a block asked for by name and the studio registered (see customControls.ts). */
function CustomControl(props: PropertyFieldProps & { control: PropertyControl }) {
  const { field, value, texts, control: Control } = props;
  const state = useFieldState(props);
  const help = texts.help(field);
  const ids = useFieldIds(help, state.error, props.note);
  const label = texts.label(field);

  return (
    <div className="field">
      <label htmlFor={ids.id} className="field__label">
        {label}
      </label>
      <Help id={ids.helpId} text={help} />
      <Control
        field={field}
        value={value}
        inputId={ids.id}
        describedBy={ids.describedBy}
        invalid={Boolean(state.error)}
        label={label}
        onChange={(next) => state.commit(next, null)}
      />
      <FieldFooter ids={ids} note={props.note} reset={props.reset} error={state.error} />
    </div>
  );
}

function UnsupportedControl({ field, texts }: PropertyFieldProps) {
  const { t } = useTranslation();
  return (
    <div className="field">
      <p className="field__label">{texts.label(field)}</p>
      <p className="field__hint">{t('editor.properties.unsupported')}</p>
    </div>
  );
}

/** One field of the properties panel, with the control its schema asks for. */
export function PropertyField(props: PropertyFieldProps) {
  switch (props.field.kind) {
    case 'text':
    case 'textarea':
    case 'url':
    case 'image':
      return <TextControl {...props} />;
    case 'number':
      return <NumberControl {...props} />;
    case 'select':
    case 'token':
      return <SelectControl {...props} />;
    case 'switch':
      return <SwitchControl {...props} />;
    case 'colour':
      return <ColourControl {...props} />;
    case 'fieldset':
      return <FieldsetControl {...props} />;
    case 'custom': {
      const control = props.field.control ? propertyControl(props.field.control) : undefined;
      return control ? (
        <CustomControl {...props} control={control} />
      ) : (
        <UnsupportedControl {...props} />
      );
    }
    case 'unsupported':
      return <UnsupportedControl {...props} />;
  }
}
