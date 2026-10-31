import { useId } from 'react';

interface TextFieldProps {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password';
  autoComplete: string;
  required?: boolean;
  /** Help shown under the label, for example password rules. */
  hint?: string;
  /** Error message; marks the field invalid and is read out together with it. */
  error?: string;
  defaultValue?: string;
  /** For names typed as they are (usernames): no capital first letter, no spelling marks. */
  autoCapitalize?: 'none' | 'sentences';
  spellCheck?: boolean;
}

/** A labelled input whose hint and error are linked to it with aria-describedby. */
export function TextField({
  name,
  label,
  type = 'text',
  autoComplete,
  required = false,
  hint,
  error,
  defaultValue,
  autoCapitalize,
  spellCheck,
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        defaultValue={defaultValue}
        autoCapitalize={autoCapitalize}
        spellCheck={spellCheck}
        className="field__input"
      />
      {error && (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
    </div>
  );
}
