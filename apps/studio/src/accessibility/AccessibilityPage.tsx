import { announce } from '@ssb/a11y';
import { Send } from 'lucide-react';
import { type FormEvent, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../api/client';
import { sendFeedback } from '../api/feedback';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { usePageMeta } from '../seo/usePageMeta';
import { displayModes } from '../display/preferences';
import { isEmail } from '../wizard/buildSite';

/** When the statement was last reviewed (ISO date); update it with every review. */
export const statementDate = '2026-10-20';

const limitations = ['drawing', 'voice', 'preview', 'content', 'assistant'] as const;
const keyRows = [
  'tab',
  'arrows',
  'enter',
  'f2',
  'delete',
  'altArrows',
  'undo',
  'redo',
  'f8',
  'altO',
  'altM',
  'ctrlK',
  'ctrlS',
  'escape',
] as const;
const checks = ['axe', 'keyboard', 'tree', 'manual', 'people'] as const;

/** The fields of the report form and their controls, in order. */
const reportFields = [
  ['message', 'textarea'],
  ['page', 'text'],
  ['assistiveTech', 'text'],
  ['email', 'email'],
] as const;

type Problems = Partial<Record<'message' | 'email', string>>;

/** What is wrong with a report, by field; nothing when it can be sent. */
export function reportProblems(message: string, email: string): Problems {
  const problems: Problems = {};
  if (!message.trim()) problems.message = 'statement.report.errors.message';
  if (email.trim() && !isEmail(email)) problems.email = 'statement.report.errors.email';
  return problems;
}

/** The form for reporting an accessibility problem; it works without logging in. */
function ReportForm() {
  const { t } = useTranslation();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [problems, setProblems] = useState<Problems>({});
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed' | 'limited'>('idle');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const found = reportProblems(text('message'), text('email'));
    setProblems(found);
    const first = (['message', 'email'] as const).find((field) => found[field]);
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    setState('sending');
    try {
      await sendFeedback({
        kind: 'accessibility',
        message: text('message'),
        page: text('page') || null,
        assistiveTech: text('assistiveTech') || null,
        email: text('email') || null,
      });
      setState('sent');
      formRef.current?.reset();
      announce(t('statement.report.sent'));
    } catch (error) {
      // Our server takes 5 reports an hour from one address; saying "check the connection"
      // then would send people looking for a problem that is not there.
      const limited = error instanceof ApiError && error.code === 'too_many_attempts';
      setState(limited ? 'limited' : 'failed');
    }
  };

  const field = (
    name: 'message' | 'page' | 'assistiveTech' | 'email',
    control: 'textarea' | 'text' | 'email',
  ) => {
    const fieldId = `${id}-${name}`;
    const problem = name === 'message' || name === 'email' ? problems[name] : undefined;
    const describedBy = [`${fieldId}-hint`, problem && `${fieldId}-error`]
      .filter(Boolean)
      .join(' ');
    const common = {
      id: fieldId,
      name,
      className: 'field__input',
      'aria-describedby': describedBy,
      'aria-invalid': problem ? true : undefined,
    };
    return (
      <div key={name} className="field">
        <label htmlFor={fieldId} className="field__label">
          {t(`statement.report.${name}`)}
        </label>
        <p id={`${fieldId}-hint`} className="field__hint">
          {t(`statement.report.${name}Hint`)}
        </p>
        {control === 'textarea' ? (
          <textarea {...common} rows={5} required />
        ) : (
          <input {...common} type={control} autoComplete={control === 'email' ? 'email' : 'off'} />
        )}
        {problem && (
          <p id={`${fieldId}-error`} className="field__error">
            {t(problem as 'statement.report.errors.message')}
          </p>
        )}
      </div>
    );
  };

  return (
    <form
      ref={formRef}
      className="form statement__form"
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      {reportFields.map(([name, control]) => field(name, control))}
      <div>
        <button
          type="submit"
          className="button button--primary"
          aria-disabled={state === 'sending' || undefined}
        >
          <Send className="icon" aria-hidden="true" />
          {state === 'sending' ? t('statement.report.sending') : t('statement.report.send')}
        </button>
      </div>
      {state === 'sent' && <p className="statement__sent">{t('statement.report.sent')}</p>}
      {(state === 'failed' || state === 'limited') && (
        <p role="alert" className="form-alert">
          {t(state === 'limited' ? 'statement.report.limited' : 'statement.report.failed')}
        </p>
      )}
    </form>
  );
}

/**
 * The accessibility statement (A19): what the studio aims for, how far it is, the known gaps and
 * their alternatives, the settings, the keys, how it is checked, and a way to report a problem.
 */
export function AccessibilityPage() {
  const { t, i18n } = useTranslation();
  useDocumentTitle(t('statement.title'));
  usePageMeta({ description: t('statement.lead') });
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(
    new Date(`${statementDate}T12:00:00Z`),
  );

  return (
    <article className="statement">
      <PageHeading>{t('statement.title')}</PageHeading>
      <p className="statement__lead">{t('statement.lead')}</p>

      <section aria-labelledby="statement-standard">
        <h2 id="statement-standard">{t('statement.standard.title')}</h2>
        <p>{t('statement.standard.text')}</p>
      </section>

      <section aria-labelledby="statement-status">
        <h2 id="statement-status">{t('statement.status.title')}</h2>
        <p>{t('statement.status.text')}</p>
        <ul>
          {limitations.map((item) => (
            <li key={item}>{t(`statement.status.items.${item}`)}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="statement-settings">
        <h2 id="statement-settings">{t('statement.settings.title')}</h2>
        <p>{t('statement.settings.text')}</p>
        <ul>
          {displayModes.map((mode) => (
            <li key={mode}>
              <strong>{t(`display.modes.${mode}.name`)}</strong>
              {' – '}
              {t(`display.modes.${mode}.description`)}
            </li>
          ))}
        </ul>
        <p>{t('statement.settings.system')}</p>
      </section>

      <section aria-labelledby="statement-keys">
        <h2 id="statement-keys">{t('statement.keys.title')}</h2>
        <div className="statement__table-wrap">
          <table className="manage-table statement__keys">
            <caption className="visually-hidden">{t('statement.keys.caption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('statement.keys.key')}</th>
                <th scope="col">{t('statement.keys.action')}</th>
              </tr>
            </thead>
            <tbody>
              {keyRows.map((row) => (
                <tr key={row}>
                  <th scope="row">
                    <kbd>{t(`statement.keys.rows.${row}.key`)}</kbd>
                  </th>
                  <td>{t(`statement.keys.rows.${row}.action`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="statement-testing">
        <h2 id="statement-testing">{t('statement.testing.title')}</h2>
        <ul>
          {checks.map((item) => (
            <li key={item}>{t(`statement.testing.items.${item}`)}</li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="statement-report">
        <h2 id="statement-report">{t('statement.report.title')}</h2>
        <p>{t('statement.report.text')}</p>
        <ReportForm />
      </section>

      <p className="statement__date">{t('statement.date', { date })}</p>
    </article>
  );
}
