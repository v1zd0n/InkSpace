import { announce } from '@ssb/a11y';
import { CircleCheck, CircleDashed, Eye, Inbox, Pencil, Rocket } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { listForms } from '../../api/manage';
import { publishProject } from '../../api/projects';
import { paths } from '../../paths';
import { pushAfterPublish } from '../../github/githubStore';
import { useProjectData } from '../../projects/loaders';
import { Loaded, Panel, useDateTime } from '../parts';
import { useApiData } from '../useApiData';
import { ShareSite } from '../../components/ShareSite';
import { DownloadSiteButton } from './DownloadSite';
import { SiteCheckLine, useSiteCheck } from './SiteCheck';

/** Overview: is the site online, where, since when, and the most common next steps. */
export function OverviewPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const dateTime = useDateTime();
  const [state, setState] = useState({ publishedAt: project.publishedAt, url: project.url });
  const [publishing, setPublishing] = useState<'idle' | 'busy' | 'failed'>('idle');
  const forms = useApiData(`forms:${project.id}`, () => listForms(project.id));
  const online = Boolean(state.publishedAt && state.url);
  const check = useSiteCheck(project.id);

  const publish = async () => {
    setPublishing('busy');
    try {
      const result = await publishProject(project.id);
      void pushAfterPublish(project.id);
      setState(result);
      setPublishing('idle');
      announce(t('manage.overview.published', { url: result.url }));
      void check.run({ afterPublish: true });
    } catch {
      setPublishing('failed');
    }
  };

  return (
    <Panel title={t('manage.overview.title')} intro={t('manage.overview.intro')}>
      <div className="manage-status" data-online={online}>
        {online ? (
          <CircleCheck className="icon manage-status__icon" aria-hidden="true" />
        ) : (
          <CircleDashed className="icon manage-status__icon" aria-hidden="true" />
        )}
        <div className="manage-status__text">
          <p className="manage-status__state">
            {online ? t('manage.overview.online') : t('manage.overview.offline')}
          </p>
          {online && state.url && state.publishedAt ? (
            <p>
              {t('manage.overview.address')}{' '}
              <a href={state.url} target="_blank" rel="noreferrer">
                {state.url}
                <span className="visually-hidden"> {t('manage.newTab')}</span>
              </a>
              <br />
              {t('manage.overview.lastPublished', { date: dateTime(state.publishedAt) })}
            </p>
          ) : (
            <p>{t('manage.overview.offlineText')}</p>
          )}
          {online && <SiteCheckLine projectId={project.id} check={check} />}
          {online && state.url && <ShareSite url={state.url} name={project.name} />}
        </div>
      </div>

      <ul className="manage-actions">
        <li>
          <Link to={paths.editor(project.id)} className="button">
            <Pencil className="icon" aria-hidden="true" />
            {t('manage.overview.edit')}
          </Link>
        </li>
        <li>
          <Link to={paths.preview(project.id)} className="button">
            <Eye className="icon" aria-hidden="true" />
            {t('manage.overview.preview')}
          </Link>
        </li>
        <li>
          <button
            type="button"
            className="button button--primary"
            disabled={publishing === 'busy'}
            onClick={() => void publish()}
          >
            <Rocket className="icon" aria-hidden="true" />
            {online ? t('manage.overview.publishAgain') : t('manage.overview.publish')}
          </button>
        </li>
        <li>
          <DownloadSiteButton projectId={project.id} />
        </li>
      </ul>
      {publishing === 'busy' && <p role="status">{t('manage.overview.publishing')}</p>}
      {publishing === 'failed' && (
        <p role="alert" className="manage-error">
          {t('manage.overview.publishFailed')}
        </p>
      )}

      <Loaded data={forms}>
        {(value) => {
          const messages = value.items.reduce((sum, form) => sum + form.submissions, 0);
          return (
            <p className="manage-note">
              <Inbox className="icon" aria-hidden="true" />
              {value.items.length
                ? t('manage.overview.messages', { count: messages })
                : t('manage.overview.noForms')}{' '}
              <Link to={paths.managePanel(project.id, 'forms')}>
                {t('manage.overview.toForms')}
              </Link>
            </p>
          );
        }}
      </Loaded>
    </Panel>
  );
}
