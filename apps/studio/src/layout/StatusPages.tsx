import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

import { Snail } from '../art/snail/Snail';
import type { SnailFeeling } from '../art/snail/snailMoves';
import { PageHeading } from '../components/PageHeading';
import { mainContentId, SkipLink } from '../components/SkipLink';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { usePageMeta } from '../seo/usePageMeta';
import { paths } from '../paths';
import { useOnline } from '../utils/useOnline';
import { LoadingSketch } from './LoadingSketch';
import { PublicLayout } from './PublicLayout';

type Message = 'errors.notFound' | 'errors.projectNotFound' | 'errors.generic' | 'errors.offline';

const codes: Record<Message, string> = {
  'errors.notFound': '404',
  'errors.projectNotFound': '404',
  'errors.generic': '500',
  'errors.offline': '',
};

/** How the snail takes each problem (decoration; the words say it all). */
export const snailFor: Record<Message, SnailFeeling> = {
  'errors.notFound': 'confused',
  'errors.projectNotFound': 'shrug',
  'errors.generic': 'oops',
  'errors.offline': 'sleepy',
};

/** The message for a route error: missing, no connection, or something else. */
export function messageFor(error: unknown, online: boolean, notFound: Message): Message {
  if (isNotFound(error)) return notFound;
  return online ? 'errors.generic' : 'errors.offline';
}

function MessageContent({ message }: { message: Message }) {
  const { t } = useTranslation();
  useDocumentTitle(t(`${message}.title`));
  // Error pages answer with status 200 (the studio is one page), so they say noindex instead.
  usePageMeta({ noindex: true });
  // Something went wrong or the connection went: trying again may be all it takes.
  const canRetry = message === 'errors.generic' || message === 'errors.offline';

  return (
    <div className="status-page">
      <Snail className="status-page__snail" feeling={snailFor[message]} />
      {codes[message] && (
        <p className="status-page__code" aria-hidden="true">
          {codes[message]}
        </p>
      )}
      <PageHeading>{t(`${message}.title`)}</PageHeading>
      <p>{t(`${message}.text`)}</p>
      <div className="status-page__actions">
        {canRetry && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => window.location.reload()}
          >
            {t('errors.retry')}
          </button>
        )}
        <Link to={paths.home} className={canRetry ? 'button' : 'button button--primary'}>
          {t('common.backToProjects')}
        </Link>
      </div>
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

/** Shown while the first page loads: a pencil sketching a little site on the desk. */
export function LoadingPage() {
  return (
    <main id={mainContentId} className="loading-page">
      <LoadingSketch />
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
  const online = useOnline();
  useLogRouteError(error);

  return (
    <>
      <SkipLink />
      <PublicLayout>
        <MessageContent message={messageFor(error, online, 'errors.notFound')} />
      </PublicLayout>
    </>
  );
}

/** Error boundary of the project pages, e.g. for a project that does not exist. */
export function ProjectErrorPage() {
  const error = useRouteError();
  const online = useOnline();
  useLogRouteError(error);

  return (
    <PublicLayout>
      <MessageContent message={messageFor(error, online, 'errors.projectNotFound')} />
    </PublicLayout>
  );
}
