import { announce } from '@ssb/a11y';
import { CloudOff, Globe, Rocket, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRevalidator } from 'react-router';

import {
  listPublications,
  type Publication,
  restorePublication,
  unpublishProject,
} from '../../api/manage';
import { publishProject } from '../../api/projects';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GitHubRepositoryPart } from '../../github/GitHubRepository';
import { pushAfterPublish } from '../../github/githubStore';
import { useProjectData } from '../../projects/loaders';
import { Loaded, Panel, PanelPart, useDateTime } from '../parts';
import { useApiData } from '../useApiData';
import { SiteCheckPart, useSiteCheck } from './SiteCheck';

/**
 * Publishing: where the site goes, publish now, take it offline, and every earlier publication
 * to go back to.
 */
export function PublishingPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const dateTime = useDateTime();
  const publications = useApiData(`publications:${project.id}`, () => listPublications(project.id));
  const [restoring, setRestoring] = useState<Publication | null>(null);
  const [busy, setBusy] = useState(false);
  const [takingDown, setTakingDown] = useState(false);
  const revalidator = useRevalidator();
  const check = useSiteCheck(project.id);
  const canCheck = project.role !== 'viewer';
  const online =
    publications.status === 'ready'
      ? publications.data.some((item) => item.current)
      : Boolean(project.url);

  const publish = async () => {
    setBusy(true);
    try {
      const result = await publishProject(project.id);
      announce(t('manage.publishing.published', { url: result.url }));
      void pushAfterPublish(project.id);
      await publications.reload();
      // What went online is checked right away; it never holds publishing up.
      void check.run({ afterPublish: true });
    } finally {
      setBusy(false);
    }
  };

  const takeDown = async () => {
    setTakingDown(false);
    setBusy(true);
    try {
      await unpublishProject(project.id);
      announce(t('manage.publishing.takenDown'));
      await publications.reload();
      // The overview and the top bar say whether the site is online: they read the project.
      await revalidator.revalidate();
    } finally {
      setBusy(false);
    }
  };

  const restore = async (publication: Publication) => {
    setRestoring(null);
    await restorePublication(project.id, publication.id);
    announce(t('manage.publishing.restored', { date: dateTime(publication.publishedAt) }));
    await publications.reload();
    void check.run({ afterPublish: true });
  };

  return (
    <Panel title={t('manage.publishing.title')} intro={t('manage.publishing.intro')} help="publish">
      <PanelPart title={t('manage.publishing.target')}>
        <p className="manage-note">
          <Globe className="icon" aria-hidden="true" />
          {t('manage.publishing.targetText')}
        </p>
        <button
          type="button"
          className="button button--primary"
          disabled={busy}
          onClick={() => void publish()}
        >
          <Rocket className="icon" aria-hidden="true" />
          {t('manage.publishing.publishNow')}
        </button>
        {canCheck &&
          (online ? (
            <>
              <p className="manage-note">{t('manage.publishing.takeDownNote')}</p>
              <button
                type="button"
                className="button button--danger"
                disabled={busy}
                onClick={() => setTakingDown(true)}
              >
                <CloudOff className="icon" aria-hidden="true" />
                {t('manage.publishing.takeDown')}
              </button>
            </>
          ) : (
            publications.status === 'ready' &&
            publications.data.length > 0 && (
              <p className="manage-note">{t('manage.publishing.offline')}</p>
            )
          ))}
      </PanelPart>

      {canCheck && <GitHubRepositoryPart projectId={project.id} projectName={project.name} />}

      <SiteCheckPart projectId={project.id} check={check} canCheck={canCheck} />

      <PanelPart title={t('manage.publishing.history')}>
        <Loaded data={publications}>
          {(items) =>
            items.length === 0 ? (
              <p className="empty-state">{t('manage.publishing.none')}</p>
            ) : (
              <div className="manage-table-wrap">
                <table className="manage-table">
                  <caption className="visually-hidden">{t('manage.publishing.history')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('manage.publishing.when')}</th>
                      <th scope="col">{t('manage.publishing.state')}</th>
                      <th scope="col">{t('manage.publishing.action')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id}>
                        <th scope="row">{dateTime(item.publishedAt)}</th>
                        <td>
                          {item.current ? (
                            <span className="badge badge--success">
                              {t('manage.publishing.online')}
                            </span>
                          ) : (
                            t('manage.publishing.earlier')
                          )}
                        </td>
                        <td>
                          {!item.current && (
                            <button
                              type="button"
                              className="button button--small"
                              aria-label={t('manage.publishing.restoreLabel', {
                                date: dateTime(item.publishedAt),
                              })}
                              onClick={() => setRestoring(item)}
                            >
                              <Undo2 className="icon" aria-hidden="true" />
                              {t('manage.publishing.restore')}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          }
        </Loaded>
      </PanelPart>

      <ConfirmDialog
        open={restoring !== null}
        title={t('manage.publishing.confirmTitle')}
        description={t('manage.publishing.confirmText', {
          date: restoring ? dateTime(restoring.publishedAt) : '',
        })}
        confirmLabel={t('manage.publishing.restore')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => restoring && void restore(restoring)}
        onCancel={() => setRestoring(null)}
      />

      <ConfirmDialog
        open={takingDown}
        title={t('manage.publishing.takeDownConfirmTitle')}
        description={t('manage.publishing.takeDownConfirmText', {
          url: project.url ?? t('manage.publishing.title'),
        })}
        confirmLabel={t('manage.publishing.takeDown')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void takeDown()}
        onCancel={() => setTakingDown(false)}
      />
    </Panel>
  );
}
