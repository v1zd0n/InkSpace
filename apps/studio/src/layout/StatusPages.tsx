import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { mainContentId, SkipLink } from '../components/SkipLink';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { PublicLayout } from './PublicLayout';

type Message = 'errors.notFound' | 'errors.projectNotFound' | 'errors.generic';

function MessageContent({ message }: { message: Message }) {
  const { t } = useTranslation();
  useDocumentTitle(t(`${message}.title`));

  return (
    <div className="status-page">
      <PageHeading>{t(`${message}.title`)}</PageHeading>
      <p>{t(`${message}.text`)}</p>
      <p>
        <Link to={paths.home}>{t('common.backToProjects')}</Link>
      </p>
    </div>
  );
}

function isNotFound(error: unknown): boolean {
  return isRouteErrorResponse(error) && error.status === 404;
}

/** Shown while the first page loads. */
export function LoadingPage() {
  const { t } = useTranslation();

  return (
    <main id={mainContentId} className="loading-page">
      <p role="status">{t('common.loading')}</p>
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

  return (
    <PublicLayout>
      <MessageContent message={isNotFound(error) ? 'errors.projectNotFound' : 'errors.generic'} />
    </PublicLayout>
  );
}
