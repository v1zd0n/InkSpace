import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { mainContentId, SkipLink } from '../components/SkipLink';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { PublicLayout } from './PublicLayout';

type Message = 'errors.notFound' | 'errors.projectNotFound' | 'errors.generic';

const codes: Record<Message, string> = {
  'errors.notFound': '404',
  'errors.projectNotFound': '404',
  'errors.generic': '500',
};

function MessageContent({ message }: { message: Message }) {
  const { t } = useTranslation();
  useDocumentTitle(t(`${message}.title`));

  return (
    <div className="status-page">
      <p className="status-page__code" aria-hidden="true">
        {codes[message]}
      </p>
      <PageHeading>{t(`${message}.title`)}</PageHeading>
      <p>{t(`${message}.text`)}</p>
      <Link to={paths.home} className="button button--primary">
        {t('common.backToProjects')}
      </Link>
    </div>
  );
}

function isNotFound(error: unknown): boolean {
  return isRouteErrorResponse(error) && error.status === 404;
}

/**
 * In development, writes an unexpected error to the console: the page itself only says that
 * something went wrong, so this is where the cause can be seen.
 */
export function useLogRouteError(error: unknown) {
  useEffect(() => {
    if (import.meta.env.DEV && !isNotFound(error)) console.error('Route error:', error);
  }, [error]);
}

/** Shown while the first page loads. */
export function LoadingPage() {
  const { t } = useTranslation();

  return (
    <main id={mainContentId} className="loading-page">
      <div>
        <div className="loading-page__spinner" aria-hidden="true" />
        <p role="status">{t('common.loading')}</p>
      </div>
    </main>
  );
}

/** For addresses that match no page. */
export function NotFoundPage() {
  return <MessageContent message="errors.notFound" />;
}

/** Error boundary of the whole app. It replaces the root layout, so it brings its own skip link. */
export function RouteErrorPage() {
  const error = useRouteError();
  useLogRouteError(error);

  return (
    <>
      <SkipLink />
      <PublicLayout>
        <MessageContent message={isNotFound(error) ? 'errors.notFound' : 'errors.generic'} />
      </PublicLayout>
    </>
  );
}

/** Error boundary of the project pages, e.g. for a project that does not exist. */
export function ProjectErrorPage() {
  const error = useRouteError();
  useLogRouteError(error);

  return (
    <PublicLayout>
      <MessageContent message={isNotFound(error) ? 'errors.projectNotFound' : 'errors.generic'} />
    </PublicLayout>
  );
}
