import { announce } from '@ssb/a11y';
import { Eye, PartyPopper, Pencil, Rocket } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import type { PublishResult } from '../api/client';
import { publishProject } from '../api/projects';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { useProjectData } from '../projects/loaders';

/** The end of the wizard: the site is ready to look at, edit or publish. */
export function WizardReadyPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  useDocumentTitle(t('wizard.ready.title'));
  const [state, setState] = useState<'idle' | 'publishing' | 'failed'>('idle');
  const [published, setPublished] = useState<PublishResult | null>(null);

  const publish = async () => {
    setState('publishing');
    try {
      const result = await publishProject(project.id);
      setPublished(result);
      setState('idle');
      announce(t('wizard.ready.published', { url: result.url }));
    } catch {
      setState('failed');
    }
  };

  return (
    <div className="wizard">
      <div className="wizard__card wizard__card--ready enter">
        <span className="wizard__ready-icon" aria-hidden="true">
          <PartyPopper className="icon" />
        </span>
        <PageHeading>{t('wizard.ready.title')}</PageHeading>
        <p className="wizard__hint">{t('wizard.ready.text', { name: project.name })}</p>
        <div className="wizard__ready-actions">
          <Link to={paths.preview(project.id)} className="button button--large">
            <Eye className="icon" aria-hidden="true" />
            {t('wizard.ready.preview')}
          </Link>
          <Link to={paths.editor(project.id)} className="button button--large">
            <Pencil className="icon" aria-hidden="true" />
            {t('wizard.ready.edit')}
          </Link>
          <button
            type="button"
            className="button button--primary button--large"
            disabled={state === 'publishing'}
            onClick={() => void publish()}
          >
            <Rocket className="icon" aria-hidden="true" />
            {t('wizard.ready.publish')}
          </button>
        </div>
        {state === 'publishing' && <p role="status">{t('wizard.ready.publishing')}</p>}
        {state === 'failed' && (
          <p role="alert" className="wizard__error">
            {t('wizard.ready.failed')}
          </p>
        )}
        {published && (
          <p className="wizard__published">
            {t('wizard.ready.publishedAt')}{' '}
            <a href={published.url} target="_blank" rel="noreferrer">
              {published.url}
              <span className="visually-hidden"> {t('wizard.ready.newTab')}</span>
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
