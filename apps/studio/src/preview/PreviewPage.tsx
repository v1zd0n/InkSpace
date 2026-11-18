import { announce } from '@ssb/a11y';
import { registry, renderDocument, siteFontIds } from '@ssb/blocks';
import { pageOfLink } from '@ssb/pages';
import { Pencil } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigate } from 'react-router';

import { getPage, getSite } from '../api/pages';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { previewFontCss } from '../editor/preview/previewFonts';
import { paths } from '../paths';
import { useProjectData } from '../projects/loaders';

/** A page of a project (?page=, else the home page) and its site, for the preview. */
export async function previewLoader({ params, request }: LoaderFunctionArgs) {
  const projectId = params.projectId ?? '';
  const site = await getSite(projectId);
  const requested = new URL(request.url).searchParams.get('page');
  const shown =
    site.pages.find((page) => page.id === requested) ??
    site.pages.find((page) => page.slug === '') ??
    site.pages[0];
  const page = shown ? (await getPage(projectId, shown.id)).page : null;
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
  const navigate = useNavigate();
  useDocumentTitle(t('preview.title', { name: project.name }));
  const [fonts, setFonts] = useState<string | null>(null);

  const fontIds = siteFontIds(site.tokens, page ? [page] : [], registry).join(' ');
  useEffect(() => {
    let current = true;
    void previewFontCss(fontIds.split(' ')).then((css) => {
      if (current) setFonts(css);
    });
    return () => {
      current = false;
    };
  }, [fontIds]);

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
        <Link
          to={
            page
              ? `${paths.editor(project.id)}?page=${encodeURIComponent(page.id)}`
              : paths.editor(project.id)
          }
          className="button button--primary"
        >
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
            // The menu's links to the site's other pages open those pages here, as on the site.
            onLoad={(event) => {
              const frameDocument = event.currentTarget.contentDocument;
              frameDocument?.addEventListener('click', (click) => {
                const link = (click.target as Element | null)?.closest?.('a[href]');
                const target = link && pageOfLink(link.getAttribute('href') ?? '', site.pages);
                if (!target) return;
                click.preventDefault();
                announce(t('editor.pages.opened', { title: target.title }));
                void navigate(`${paths.preview(project.id)}?page=${encodeURIComponent(target.id)}`);
              });
            }}
          />
        )
      ) : (
        <p className="empty-state">{t('preview.empty')}</p>
      )}
    </div>
  );
}
