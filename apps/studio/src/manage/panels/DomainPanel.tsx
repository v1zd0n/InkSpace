import { announce } from '@ssb/a11y';
import { CircleCheck, Clock } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  checkDomain,
  type DomainState,
  getDomain,
  removeDomain,
  setDomain,
} from '../../api/manage';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useProjectData } from '../../projects/loaders';
import { CopyButton, Loaded, Panel, PanelPart } from '../parts';
import { useApiData } from '../useApiData';

/** Which step of the domain set-up people are on. */
export function domainStep(state: DomainState): 1 | 2 | 3 {
  if (!state.custom) return 1;
  return state.custom.status === 'active' ? 3 : 2;
}

function Steps({ step }: { step: 1 | 2 | 3 }) {
  const { t } = useTranslation();
  return (
    <ol className="manage-steps">
      {([1, 2, 3] as const).map((number) => (
        <li
          key={number}
          aria-current={number === step ? 'step' : undefined}
          data-done={number < step || undefined}
        >
          {t(`manage.domain.steps.${number}`)}
        </li>
      ))}
    </ol>
  );
}

function DomainForm({ onSet }: { onSet(name: string): Promise<boolean> }) {
  const { t } = useTranslation();
  const id = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!(await onSet(value))) {
      setError(t('manage.domain.invalid'));
      document.getElementById(id)?.focus();
    }
  };

  return (
    <form className="manage-inline-form" onSubmit={(event) => void submit(event)} noValidate>
      <div className="field">
        <label htmlFor={id} className="field__label">
          {t('manage.domain.name')}
        </label>
        <p id={`${id}-hint`} className="field__hint">
          {t('manage.domain.nameHint')}
        </p>
        <input
          id={id}
          type="text"
          inputMode="url"
          autoComplete="off"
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
        {t('manage.domain.continue')}
      </button>
    </form>
  );
}

/** Domain: the site's own address, and a step-by-step way to an own domain with its DNS records. */
export function DomainPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const domain = useApiData(`domain:${project.id}`, () => getDomain(project.id));
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [checked, setChecked] = useState(false);

  const set = async (name: string) => {
    try {
      domain.set(await setDomain(project.id, name));
      announce(t('manage.domain.recordsReady'));
      return true;
    } catch {
      return false;
    }
  };

  const check = async () => {
    const state = await checkDomain(project.id);
    domain.set(state);
    setChecked(true);
    announce(
      state.custom?.status === 'active' ? t('manage.domain.active') : t('manage.domain.notYet'),
    );
  };

  return (
    <Panel title={t('manage.domain.title')} intro={t('manage.domain.intro')} help="domain">
      <Loaded data={domain}>
        {(state) => {
          const step = domainStep(state);
          return (
            <>
              <p className="manage-note">
                {t('manage.domain.ownAddress')}{' '}
                <a href={state.address} target="_blank" rel="noreferrer">
                  {state.address}
                  <span className="visually-hidden"> {t('manage.newTab')}</span>
                </a>
              </p>
              <Steps step={step} />
              {step === 1 && (
                <PanelPart title={t('manage.domain.steps.1')}>
                  <DomainForm onSet={set} />
                </PanelPart>
              )}
              {state.custom && step === 2 && (
                <PanelPart title={t('manage.domain.steps.2')}>
                  <p>{t('manage.domain.recordsText', { name: state.custom.name })}</p>
                  <div className="manage-table-wrap">
                    <table className="manage-table">
                      <caption className="visually-hidden">
                        {t('manage.domain.recordsCaption', { name: state.custom.name })}
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">{t('manage.domain.type')}</th>
                          <th scope="col">{t('manage.domain.host')}</th>
                          <th scope="col">{t('manage.domain.value')}</th>
                          <td />
                        </tr>
                      </thead>
                      <tbody>
                        {state.custom.records.map((record) => (
                          <tr key={`${record.type}-${record.name}`}>
                            <th scope="row">{record.type}</th>
                            <td>
                              <code>{record.name}</code>
                            </td>
                            <td>
                              <code>{record.value}</code>
                            </td>
                            <td>
                              <CopyButton
                                value={record.value}
                                label={t('manage.domain.copy', {
                                  type: record.type,
                                  name: record.name,
                                })}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    type="button"
                    className="button button--primary"
                    onClick={() => void check()}
                  >
                    {t('manage.domain.check')}
                  </button>
                  {checked && (
                    <p className="manage-note">
                      <Clock className="icon" aria-hidden="true" />
                      {t('manage.domain.notYet')}
                    </p>
                  )}
                </PanelPart>
              )}
              {state.custom && step === 3 && (
                <PanelPart title={t('manage.domain.steps.3')}>
                  <p className="manage-note manage-note--success">
                    <CircleCheck className="icon" aria-hidden="true" />
                    {t('manage.domain.activeAt', { name: state.custom.name })}
                  </p>
                </PanelPart>
              )}
              {state.custom && (
                <button
                  type="button"
                  className="button button--danger"
                  onClick={() => setConfirmRemove(true)}
                >
                  {t('manage.domain.remove')}
                </button>
              )}
              <ConfirmDialog
                open={confirmRemove}
                title={t('manage.domain.removeTitle')}
                description={t('manage.domain.removeText', { name: state.custom?.name ?? '' })}
                confirmLabel={t('manage.domain.remove')}
                cancelLabel={t('common.cancel')}
                onConfirm={() => {
                  setConfirmRemove(false);
                  void removeDomain(project.id).then((next) => {
                    domain.set(next);
                    setChecked(false);
                    announce(t('manage.domain.removed'));
                  });
                }}
                onCancel={() => setConfirmRemove(false)}
              />
            </>
          );
        }}
      </Loaded>
    </Panel>
  );
}
