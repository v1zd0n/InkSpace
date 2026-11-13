import { announce } from '@ssb/a11y';
import { fontById } from '@ssb/blocks';
import type { Seo } from '@ssb/schema';
import { type FormEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { uploadMedia } from '../../api/blog';
import { savePageSeo } from '../../api/manage';
import { getPage, getSite, VersionConflictError } from '../../api/pages';
import { useProjectData } from '../../projects/loaders';
import { Loaded, Panel } from '../parts';
import { useApiData } from '../useApiData';
import { makeShareImage, type ShareLook } from './shareImage';
import { SiteIconPart } from './SiteIcon';

/** Lengths search engines show (the same as the page format's limits). */
export const seoLimits = { title: 70, description: 160 } as const;

/** "34 от 70 знака", or how many too many. */
export function lengthNote(
  length: number,
  limit: number,
): { key: 'within' | 'over'; count: number } {
  return length <= limit
    ? { key: 'within', count: length }
    : { key: 'over', count: length - limit };
}

function CountedField({
  label,
  hint,
  value,
  limit,
  onChange,
  multiline,
}: {
  label: string;
  hint: string;
  value: string;
  limit: number;
  onChange(value: string): void;
  multiline?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const note = lengthNote(value.length, limit);
  const over = note.key === 'over';
  const common = {
    id,
    value,
    className: 'field__input',
    'aria-invalid': over ? true : undefined,
    'aria-describedby': `${id}-hint ${id}-count`,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <p id={`${id}-hint`} className="field__hint">
        {hint}
      </p>
      {multiline ? <textarea {...common} rows={3} /> : <input {...common} type="text" />}
      <p id={`${id}-count`} className={over ? 'field__error' : 'field__hint'}>
        {over
          ? t('manage.seo.over', { count: note.count, limit })
          : t('manage.seo.within', { count: note.count, limit })}
      </p>
    </div>
  );
}

/** The address shown on the card for sharing: the host of the site, or its name before publishing. */
export function shareHost(url: string | null | undefined, name: string): string {
  if (!url) return name;
  try {
    return new URL(url).host;
  } catch {
    return name;
  }
}

function SeoForm({
  projectId,
  pageId,
  initial,
  version,
  look,
  host,
}: {
  projectId: string;
  pageId: string;
  initial: Seo;
  version: number;
  /** The theme and name of the site, for the picture for sharing. */
  look: Omit<ShareLook, 'description'>;
  host: string;
}) {
  const { t } = useTranslation();
  const noindexId = useId();
  const [seo, setSeo] = useState<Seo>(initial);
  const [making, setMaking] = useState<'idle' | 'busy' | 'failed'>('idle');

  // Draws the picture from the name, the description and the theme, and puts it in the field;
  // "Запази" keeps it, like every other change of the form.
  const makeImage = async () => {
    setMaking('busy');
    try {
      const blob = await makeShareImage({ ...look, description: seo.description ?? '' });
      const media = await uploadMedia(projectId, blob, 'spodelyane.png');
      setSeo((current) => ({ ...current, image: media.url }));
      setMaking('idle');
      announce(t('manage.seo.share.made'));
    } catch {
      setMaking('failed');
    }
  };
  const [base, setBase] = useState(version);
  const [state, setState] = useState<'idle' | 'saved' | 'conflict' | 'failed'>('idle');
  const tooLong =
    (seo.title?.length ?? 0) > seoLimits.title ||
    (seo.description?.length ?? 0) > seoLimits.description;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (tooLong) return;
    const clean: Seo = Object.fromEntries(
      Object.entries(seo).filter(
        ([, value]) => value !== '' && value !== undefined && value !== false,
      ),
    );
    try {
      setBase(await savePageSeo(projectId, pageId, base, clean));
      setState('saved');
      announce(t('manage.seo.saved'));
    } catch (error) {
      setState(error instanceof VersionConflictError ? 'conflict' : 'failed');
    }
  };

  return (
    <form className="manage-form" onSubmit={(event) => void save(event)} noValidate>
      <CountedField
        label={t('manage.seo.pageTitle')}
        hint={t('manage.seo.pageTitleHint')}
        value={seo.title ?? ''}
        limit={seoLimits.title}
        onChange={(title) => setSeo({ ...seo, title })}
      />
      <CountedField
        label={t('manage.seo.description')}
        hint={t('manage.seo.descriptionHint')}
        value={seo.description ?? ''}
        limit={seoLimits.description}
        onChange={(description) => setSeo({ ...seo, description })}
        multiline
      />
      <div className="field">
        <label htmlFor={`${noindexId}-image`} className="field__label">
          {t('manage.seo.image')}
        </label>
        <p id={`${noindexId}-image-hint`} className="field__hint">
          {t('manage.seo.imageHint')}
        </p>
        <input
          id={`${noindexId}-image`}
          type="url"
          className="field__input"
          value={seo.image ?? ''}
          aria-describedby={`${noindexId}-image-hint`}
          onChange={(event) => setSeo({ ...seo, image: event.target.value })}
        />
        <div className="seo-share__make">
          <button
            type="button"
            className="button button--small"
            disabled={making === 'busy'}
            onClick={() => void makeImage()}
          >
            {t('manage.seo.share.make')}
          </button>
          {making === 'busy' && <span role="status">{t('manage.seo.share.making')}</span>}
          {making === 'failed' && (
            <span role="alert" className="manage-error">
              {t('manage.seo.share.failed')}
            </span>
          )}
        </div>
      </div>
      <div className="field__switch">
        <input
          id={noindexId}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={seo.noindex === true}
          onChange={(event) => setSeo({ ...seo, noindex: event.target.checked })}
        />
        <label htmlFor={noindexId} className="field__label">
          {t('manage.seo.noindex')}
        </label>
      </div>

      <h3 className="seo-share__heading">{t('manage.seo.share.preview')}</h3>
      {/* The same texts as the fields above, laid out like a shared link; the fields say it. */}
      <div className="share-card" aria-hidden="true">
        {seo.image ? (
          <img className="share-card__image" src={seo.image} alt="" />
        ) : (
          <span className="share-card__image share-card__image--none">
            {t('manage.seo.share.noImage')}
          </span>
        )}
        <span className="share-card__text">
          <span className="share-card__host">{host}</span>
          <span className="share-card__title">{seo.title || look.name}</span>
          <span className="share-card__description">
            {seo.description || t('manage.seo.previewDescription')}
          </span>
        </span>
      </div>

      <button type="submit" className="button button--primary" disabled={tooLong}>
        {t('manage.save')}
      </button>
      {state === 'saved' && <p className="manage-saved">{t('manage.seo.saved')}</p>}
      {state === 'conflict' && (
        <p role="alert" className="manage-error">
          {t('manage.seo.conflict')}
        </p>
      )}
      {state === 'failed' && (
        <p role="alert" className="manage-error">
          {t('manage.saveFailed')}
        </p>
      )}
    </form>
  );
}

/** SEO: the search and sharing texts of the home page, with length counters and a preview. */
export function SeoPanel() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const page = useApiData(`seo:${project.id}`, async () => {
    const site = await getSite(project.id);
    const home = site.pages[0];
    if (!home) throw new Error('No page');
    const loaded = await getPage(project.id, home.id);
    const look: Omit<ShareLook, 'description'> = {
      name: site.settings.name,
      language: site.settings.language,
      primary: site.tokens.colors.primary,
      background: site.tokens.colors.background,
      text: site.tokens.colors.text,
      font: fontById(site.tokens.fonts.heading).family,
    };
    return { ...loaded, look };
  });

  return (
    <Panel title={t('manage.seo.title')} intro={t('manage.seo.intro')} help="publish">
      <Loaded data={page}>
        {(loaded) => (
          <SeoForm
            projectId={project.id}
            pageId={loaded.page.id}
            initial={loaded.page.seo}
            version={loaded.version}
            look={loaded.look}
            host={shareHost(project.url, loaded.look.name)}
          />
        )}
      </Loaded>
      <SiteIconPart />
    </Panel>
  );
}
