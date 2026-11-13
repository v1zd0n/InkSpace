import { announce } from '@ssb/a11y';
import { KeyRound, Webhook as WebhookIcon } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  type ApiKey,
  createApiKey,
  createWebhook,
  deleteApiKey,
  deleteWebhook,
  listApiKeys,
  listWebhooks,
  type Webhook,
  type WebhookEvent,
} from '../../api/manage';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useProjectData } from '../../projects/loaders';
import { CopyButton, Loaded, Panel, PanelPart, useDateTime } from '../parts';
import { useApiData } from '../useApiData';
import { DeleteSite } from './DeleteSite';
import { DownloadSite } from './DownloadSite';
import { SaveTemplate } from './SaveTemplate';

const events: WebhookEvent[] = ['published', 'form-submitted'];
const services = ['searchConsole', 'mailingList'] as const;

/** An https address (webhooks are never sent over plain http). */
export function isHttpsUrl(value: string): boolean {
  return /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(value.trim());
}

type Deleting = { kind: 'key'; item: ApiKey } | { kind: 'hook'; item: Webhook } | null;

/** Advanced: API keys (the whole key shown once), webhooks and connected services. */
export function AdvancedPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const dateTime = useDateTime();
  const keys = useApiData(`keys:${project.id}`, () => listApiKeys(project.id));
  const hooks = useApiData(`hooks:${project.id}`, () => listWebhooks(project.id));
  const keyNameId = useId();
  const hookUrlId = useId();
  const [keyName, setKeyName] = useState('');
  const [newKey, setNewKey] = useState<string | null>(null);
  const [hookUrl, setHookUrl] = useState('');
  const [hookEvents, setHookEvents] = useState<WebhookEvent[]>(['published']);
  const [errors, setErrors] = useState<{ key?: string; hook?: string }>({});
  const [deleting, setDeleting] = useState<Deleting>(null);

  const addKey = async (event: FormEvent) => {
    event.preventDefault();
    if (!keyName.trim()) {
      setErrors({ key: t('manage.advanced.keyNameMissing') });
      document.getElementById(keyNameId)?.focus();
      return;
    }
    setErrors({});
    const created = await createApiKey(project.id, keyName.trim());
    keys.set(created.items);
    setNewKey(created.key);
    setKeyName('');
    announce(t('manage.advanced.keyCreated'));
  };

  const addHook = async (event: FormEvent) => {
    event.preventDefault();
    if (!isHttpsUrl(hookUrl) || hookEvents.length === 0) {
      setErrors({ hook: t('manage.advanced.hookInvalid') });
      document.getElementById(hookUrlId)?.focus();
      return;
    }
    setErrors({});
    hooks.set(await createWebhook(project.id, hookUrl.trim(), hookEvents));
    setHookUrl('');
    announce(t('manage.advanced.hookCreated'));
  };

  const confirmDelete = async () => {
    const target = deleting;
    setDeleting(null);
    if (target?.kind === 'key') {
      keys.set(await deleteApiKey(project.id, target.item.id));
      announce(t('manage.advanced.keyDeleted', { name: target.item.name }));
    } else if (target?.kind === 'hook') {
      hooks.set(await deleteWebhook(project.id, target.item.id));
      announce(t('manage.advanced.hookDeleted', { url: target.item.url }));
    }
  };

  return (
    <Panel title={t('manage.advanced.title')} intro={t('manage.advanced.intro')}>
      <PanelPart title={t('manage.advanced.keys')}>
        <p className="manage-note">{t('manage.advanced.keysHelp')}</p>
        <Loaded data={keys}>
          {(items) =>
            items.length === 0 ? (
              <p className="empty-state">{t('manage.advanced.noKeys')}</p>
            ) : (
              <ul className="manage-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <span>
                      <KeyRound className="icon" aria-hidden="true" />{' '}
                      {t('manage.advanced.keyLine', {
                        name: item.name,
                        preview: item.preview,
                        date: dateTime(item.createdAt),
                      })}
                    </span>
                    <button
                      type="button"
                      className="button button--small button--ghost"
                      aria-label={t('manage.advanced.deleteKeyLabel', { name: item.name })}
                      onClick={() => setDeleting({ kind: 'key', item })}
                    >
                      {t('manage.advanced.delete')}
                    </button>
                  </li>
                ))}
              </ul>
            )
          }
        </Loaded>
        {newKey && (
          <div className="manage-secret" role="alert">
            <p>{t('manage.advanced.keyOnce')}</p>
            <code>{newKey}</code>
            <CopyButton value={newKey} label={t('manage.advanced.copyKey')} />
          </div>
        )}
        <form className="manage-inline-form" onSubmit={(event) => void addKey(event)} noValidate>
          <div className="field">
            <label htmlFor={keyNameId} className="field__label">
              {t('manage.advanced.keyName')}
            </label>
            <input
              id={keyNameId}
              type="text"
              className="field__input"
              value={keyName}
              aria-invalid={errors.key ? true : undefined}
              aria-describedby={errors.key ? `${keyNameId}-error` : undefined}
              onChange={(event) => setKeyName(event.target.value)}
            />
            {errors.key && (
              <p id={`${keyNameId}-error`} className="field__error">
                {errors.key}
              </p>
            )}
          </div>
          <button type="submit" className="button">
            {t('manage.advanced.createKey')}
          </button>
        </form>
      </PanelPart>

      <PanelPart title={t('manage.advanced.hooks')}>
        <p className="manage-note">{t('manage.advanced.hooksHelp')}</p>
        <Loaded data={hooks}>
          {(items) =>
            items.length === 0 ? (
              <p className="empty-state">{t('manage.advanced.noHooks')}</p>
            ) : (
              <ul className="manage-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <span>
                      <WebhookIcon className="icon" aria-hidden="true" />{' '}
                      {t('manage.advanced.hookLine', {
                        url: item.url,
                        events: item.events
                          .map((name) => t(`manage.advanced.events.${name}`))
                          .join(', '),
                      })}
                    </span>
                    <button
                      type="button"
                      className="button button--small button--ghost"
                      aria-label={t('manage.advanced.deleteHookLabel', { url: item.url })}
                      onClick={() => setDeleting({ kind: 'hook', item })}
                    >
                      {t('manage.advanced.delete')}
                    </button>
                  </li>
                ))}
              </ul>
            )
          }
        </Loaded>
        <form className="manage-form" onSubmit={(event) => void addHook(event)} noValidate>
          <div className="field">
            <label htmlFor={hookUrlId} className="field__label">
              {t('manage.advanced.hookUrl')}
            </label>
            <input
              id={hookUrlId}
              type="url"
              className="field__input"
              value={hookUrl}
              aria-invalid={errors.hook ? true : undefined}
              aria-describedby={errors.hook ? `${hookUrlId}-error` : undefined}
              onChange={(event) => setHookUrl(event.target.value)}
            />
            {errors.hook && (
              <p id={`${hookUrlId}-error`} className="field__error">
                {errors.hook}
              </p>
            )}
          </div>
          <fieldset className="manage-checks">
            <legend className="field__label">{t('manage.advanced.when')}</legend>
            {events.map((name) => (
              <label key={name} className="manage-check">
                <input
                  type="checkbox"
                  checked={hookEvents.includes(name)}
                  onChange={() =>
                    setHookEvents(
                      hookEvents.includes(name)
                        ? hookEvents.filter((item) => item !== name)
                        : events.filter((item) => item === name || hookEvents.includes(item)),
                    )
                  }
                />
                {t(`manage.advanced.events.${name}`)}
              </label>
            ))}
          </fieldset>
          <button type="submit" className="button">
            {t('manage.advanced.createHook')}
          </button>
        </form>
      </PanelPart>

      <PanelPart title={t('manage.advanced.services')}>
        <ul className="manage-list">
          {services.map((service) => (
            <li key={service}>
              <span>{t(`manage.advanced.serviceNames.${service}`)}</span>
              <span className="badge">{t('manage.advanced.soon')}</span>
            </li>
          ))}
        </ul>
      </PanelPart>

      <DownloadSite projectId={project.id} />

      <SaveTemplate projectId={project.id} name={project.name} />

      <DeleteSite projectId={project.id} name={project.name} />

      <ConfirmDialog
        open={deleting !== null}
        title={
          deleting?.kind === 'key'
            ? t('manage.advanced.deleteKeyTitle', { name: deleting.item.name })
            : t('manage.advanced.deleteHookTitle')
        }
        description={
          deleting?.kind === 'key'
            ? t('manage.advanced.deleteKeyText')
            : t('manage.advanced.deleteHookText')
        }
        confirmLabel={t('manage.advanced.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      />
    </Panel>
  );
}
