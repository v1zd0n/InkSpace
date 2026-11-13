import { announce } from '@ssb/a11y';
import { Download } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { type FormList, listForms, listSubmissions, type Submission } from '../../api/manage';
import { saveFormSettings } from '../../api/projects';
import { useProjectData } from '../../projects/loaders';
import { downloadText, toCsv } from '../../utils/csv';
import { isEmail } from '../../wizard/buildSite';
import { Loaded, Panel, PanelPart, useDateTime } from '../parts';
import { useApiData } from '../useApiData';

/** Messages whose name, email or text contain the filter (any letter case). */
export function filterSubmissions(items: readonly Submission[], filter: string): Submission[] {
  const query = filter.trim().toLocaleLowerCase();
  if (!query) return [...items];
  return items.filter((item) =>
    [item.name, item.email, item.message].some((value) =>
      value.toLocaleLowerCase().includes(query),
    ),
  );
}

function Recipient({ projectId, initial }: { projectId: string; initial: string | null }) {
  const { t } = useTranslation();
  const id = useId();
  const [value, setValue] = useState(initial ?? '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    if (!isEmail(value)) {
      setError(t('manage.forms.recipientInvalid'));
      document.getElementById(id)?.focus();
      return;
    }
    setError('');
    await saveFormSettings(projectId, { recipient: value.trim() });
    setSaved(true);
    announce(t('manage.forms.recipientSaved'));
  };

  return (
    <form className="manage-inline-form" onSubmit={(event) => void save(event)} noValidate>
      <div className="field">
        <label htmlFor={id} className="field__label">
          {t('manage.forms.recipient')}
        </label>
        <p id={`${id}-hint`} className="field__hint">
          {t('manage.forms.recipientHint')}
        </p>
        <input
          id={id}
          type="email"
          autoComplete="email"
          className="field__input"
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={[`${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ')}
          onChange={(event) => setValue(event.target.value)}
        />
        {error && (
          <p id={`${id}-error`} className="field__error">
            {error}
          </p>
        )}
      </div>
      <button type="submit" className="button button--primary">
        {t('manage.save')}
      </button>
      {saved && <p className="manage-saved">{t('manage.forms.recipientSaved')}</p>}
    </form>
  );
}

function Submissions({ projectId, form }: { projectId: string; form: FormList['items'][number] }) {
  const { t } = useTranslation();
  const dateTime = useDateTime();
  const filterId = useId();
  const [filter, setFilter] = useState('');
  const messages = useApiData(`messages:${projectId}:${form.id}`, () =>
    listSubmissions(projectId, form.id),
  );

  return (
    <PanelPart title={t('manage.forms.formOn', { page: form.pageTitle })}>
      <Loaded data={messages}>
        {(items) => {
          const shown = filterSubmissions(items, filter);
          return (
            <>
              <div className="manage-toolbar">
                <div className="field">
                  <label htmlFor={filterId} className="field__label">
                    {t('manage.forms.filter')}
                  </label>
                  <input
                    id={filterId}
                    type="search"
                    className="field__input"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="button"
                  disabled={items.length === 0}
                  onClick={() =>
                    downloadText(
                      `saobshtenia-${form.id}.csv`,
                      toCsv(
                        [
                          t('manage.forms.received'),
                          t('manage.forms.name'),
                          t('manage.forms.email'),
                          t('manage.forms.message'),
                        ],
                        shown.map((item) => [item.receivedAt, item.name, item.email, item.message]),
                      ),
                      'text/csv;charset=utf-8',
                    )
                  }
                >
                  <Download className="icon" aria-hidden="true" />
                  {t('manage.forms.csv')}
                </button>
              </div>
              <p className="manage-count" aria-live="polite">
                {t('manage.forms.shown', { count: shown.length, total: items.length })}
              </p>
              {shown.length > 0 && (
                <div className="manage-table-wrap">
                  <table className="manage-table">
                    <caption className="visually-hidden">
                      {t('manage.forms.tableCaption', { page: form.pageTitle })}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">{t('manage.forms.received')}</th>
                        <th scope="col">{t('manage.forms.name')}</th>
                        <th scope="col">{t('manage.forms.email')}</th>
                        <th scope="col">{t('manage.forms.message')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shown.map((item) => (
                        <tr key={item.id}>
                          <td>{dateTime(item.receivedAt)}</td>
                          <th scope="row">{item.name}</th>
                          <td>
                            <a href={`mailto:${item.email}`}>{item.email}</a>
                          </td>
                          <td>{item.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        }}
      </Loaded>
    </PanelPart>
  );
}

/** Forms: where messages go, and the messages of each form as a table with a filter and CSV. */
export function FormsPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const forms = useApiData(`forms:${project.id}`, () => listForms(project.id));

  return (
    <Panel title={t('manage.forms.title')} intro={t('manage.forms.intro')} help="forms">
      <Loaded data={forms}>
        {(value) => (
          <>
            <Recipient projectId={project.id} initial={value.recipient} />
            {value.items.length === 0 ? (
              <p className="empty-state">{t('manage.forms.none')}</p>
            ) : (
              value.items.map((form) => (
                <Submissions key={form.id} projectId={project.id} form={form} />
              ))
            )}
          </>
        )}
      </Loaded>
    </Panel>
  );
}
