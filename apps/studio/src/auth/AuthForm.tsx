import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { AuthFormResult } from './actions';
import type { AuthField } from './validation';

/**
 * After a failed submit, focus the first invalid field: its error is linked to it, so screen
 * readers read the problem right away and the user can fix it without searching.
 */
export function useFocusFirstInvalidField(result: AuthFormResult | undefined) {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!result) return;
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [result]);

  return formRef;
}

/** The translated error message of one field, if it has one. */
export function useFieldError(result: AuthFormResult | undefined) {
  const { t } = useTranslation();
  return (field: AuthField): string | undefined => {
    const key = result?.fieldErrors[field];
    return key && t(key);
  };
}

/** A problem with the whole form, e.g. a wrong password. role="alert" makes screen readers say it. */
export function FormAlert({ result }: { result: AuthFormResult | undefined }) {
  const { t } = useTranslation();
  if (!result?.formError) return null;

  return (
    <p role="alert" className="form-alert">
      {t(result.formError)}
    </p>
  );
}
