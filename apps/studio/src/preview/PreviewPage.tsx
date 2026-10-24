import { registry, renderDocument } from '@ssb/blocks';
import { Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, type LoaderFunctionArgs, useLoaderData } from 'react-router';

import { getPage, getSite } from '../api/pages';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { previewFontCss } from '../editor/preview/previewFonts';
import { paths } from '../paths';
import { useProjectData } from '../projects/loaders';

/** The home page of a project and its site, for the preview. */
export async function previewLoader({ params }: LoaderFunctionArgs) {
  const projectId = params.projectId ?? '';
  const site = await getSite(projectId);
  const home = site.pages[0];
  const page = home ? (await getPage(projectId, home.id)).page : null;
  return { site, page };
}

/**
 * The site as visitors will see it: the same HTML the published site gets, in a frame that runs
 * no scripts. The fonts of the theme go in as data, so they show without asking the studio.
 */
export function PreviewPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const { site, page } = useLoaderData<typeof previewLoader>();
  useDocumentTitle(t('preview.title', { name: project.name }));
  const [fonts, setFonts] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void previewFontCss([site.tokens.fonts.heading, site.tokens.fonts.body]).then((css) => {
      if (current) setFonts(css);
    });
    return () => {
      current = false;
    };
  }, [site.tokens.fonts.heading, site.tokens.fonts.body]);

  const html =
    page && fonts !== null
      ? renderDocument(page, {
          registry,
          tokens: site.tokens,
          settings: site.settings,
          mode: 'publish',
          head: `<style>${fonts}</style>`,
        })
      : null;

  return (
    <div className="site-preview">
      <div className="page-header">
        <div className="page-header__text">
          <PageHeading>{t('preview.title', { name: project.name })}</PageHeading>
          <p className="page-header__lead">{t('preview.lead')}</p>
        </div>
        <Link to={paths.editor(project.id)} className="button button--primary">
          <Pencil className="icon" aria-hidden="true" />
          {t('preview.edit')}
        </Link>
      </div>
      {page ? (
        html && (
          <iframe
            className="site-preview__frame"
            title={t('preview.frameTitle', { name: project.name })}
            srcDoc={html}
            // No scripts at all; same origin only so the page's own links work as in a site.
            sandbox="allow-same-origin"
          />
        )
      ) : (
        <p className="empty-state">{t('preview.empty')}</p>
      )}
    </div>
  );
}
