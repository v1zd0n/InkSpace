import { announce } from '@ssb/a11y';
import { type ChangeEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { uploadMedia } from '../../api/blog';
import { getSite } from '../../api/pages';
import { getSiteIcon, saveSiteIcon } from '../../api/projects';
import { useProjectData } from '../../projects/loaders';
import { Loaded, PanelPart } from '../parts';
import { useApiData } from '../useApiData';

/** The first letter or digit of a name, in capitals: the made icon (as services/build makes it). */
export function iconInitial(name: string, language = 'bg'): string {
  const first = name.match(/[\p{L}\p{N}]/u)?.[0];
  return first ? first.toLocaleUpperCase(language) : '•';
}

/** The file name of an uploaded picture from its address ("/media/a.png" → "a.png"). */
export function mediaFileName(url: string): string {
  return url.replace(/^.*\/media\//, '');
}

/** Where the chosen icon is seen: under /media (the mock without a dev server keeps data: addresses). */
export function iconSrc(icon: string): string {
  return icon.startsWith('data:') ? icon : `/media/${icon}`;
}

interface IconData {
  icon: string | null;
  name: string;
  language: string;
  primary: string;
}

function IconChoice({ projectId, initial }: { projectId: string; initial: IconData }) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [icon, setIcon] = useState(initial.icon);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const keep = async (next: string | null) => {
    const saved = await saveSiteIcon(projectId, next);
    setIcon(saved.icon);
    setState('idle');
    announce(t(saved.icon ? 'manage.seo.icon.chosen' : 'manage.seo.icon.madeAgain'));
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setState('busy');
    try {
      const media = await uploadMedia(projectId, file, file.name);
      await keep(mediaFileName(media.url));
    } catch {
      setState('failed');
    }
  };

  const reset = async () => {
    setState('busy');
    try {
      await keep(null);
    } catch {
      setState('failed');
    }
  };

  return (
    <div className="site-icon">
      {icon ? (
        <img className="site-icon__preview" src={iconSrc(icon)} alt="" />
      ) : (
        <span
          className="site-icon__preview site-icon__preview--made"
          style={{ background: initial.primary }}
          aria-hidden="true"
        >
          {iconInitial(initial.name, initial.language)}
        </span>
      )}
      <div className="site-icon__body">
        <p className="site-icon__now">
          {icon ? t('manage.seo.icon.own') : t('manage.seo.icon.made')}
        </p>
        <div className="site-icon__actions">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label={t('manage.seo.icon.upload')}
            hidden
            onChange={(event) => void upload(event)}
          />
          <button
            type="button"
            className="button button--small"
            disabled={state === 'busy'}
            onClick={() => fileRef.current?.click()}
          >
            {t('manage.seo.icon.upload')}
          </button>
          {icon && (
            <button
              type="button"
              className="button button--small button--ghost"
              disabled={state === 'busy'}
              onClick={() => void reset()}
            >
              {t('manage.seo.icon.reset')}
            </button>
          )}
        </div>
        <p className="manage-note">{t('manage.seo.icon.hint')}</p>
        {state === 'busy' && <p role="status">{t('manage.seo.icon.saving')}</p>}
        {state === 'failed' && (
          <p role="alert" className="manage-error">
            {t('manage.saveFailed')}
          </p>
        )}
      </div>
    </div>
  );
}

/** "Иконка на сайта": the icon of the tabs and the home screen, made from the name or a picture. */
export function SiteIconPart() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const data = useApiData(`icon:${project.id}`, async (): Promise<IconData> => {
    const [{ icon }, site] = await Promise.all([getSiteIcon(project.id), getSite(project.id)]);
    return {
      icon,
      name: site.settings.name,
      language: site.settings.language,
      primary: site.tokens.colors.primary,
    };
  });
  return (
    <PanelPart title={t('manage.seo.icon.title')}>
      <Loaded data={data}>
        {(loaded) => <IconChoice projectId={project.id} initial={loaded} />}
      </Loaded>
    </PanelPart>
  );
}
