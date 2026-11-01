import { useTranslation } from 'react-i18next';
import { Form, Link, useActionData, useLoaderData, useNavigation } from 'react-router';

import { AuthShell } from '../auth/AuthShell';
import { Avatar } from '../components/Avatar';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import type { inviteAction, inviteLoader } from './friendsActions';

/**
 * /invite/:code: someone's link to become friends. Who invites is shown before signing in; a
 * visitor without an account makes one and comes back here to accept.
 */
export function InvitePage() {
  const { t } = useTranslation();
  const { code, signedIn, info } = useLoaderData<typeof inviteLoader>();
  const result = useActionData<typeof inviteAction>();
  const accepting = useNavigation().state === 'submitting';
  const back = new URLSearchParams({ redirectTo: paths.invite(code) }).toString();
  const name = info?.inviter.displayName ?? '';
  useDocumentTitle(
    info ? t('friends.invitePage.title', { name }) : t('friends.invitePage.missingTitle'),
  );

  return (
    <AuthShell>
      <div className="auth-card invite-card">
        {!info ? (
          <>
            <PageHeading>{t('friends.invitePage.missingTitle')}</PageHeading>
            <p>{t('friends.problems.inviteNotFound')}</p>
          </>
        ) : (
          <>
            <Avatar name={name} path={info.inviter.avatarPath} size="large" />
            <PageHeading>{t('friends.invitePage.title', { name })}</PageHeading>
            <p className="auth-card__intro">
              {t('friends.invitePage.intro', { username: info.inviter.username })}
            </p>
            {result?.problem && (
              <p role="alert" className="form-alert">
                {t(`friends.problems.${result.problem}`)}
              </p>
            )}
            {info.expired ? (
              <p role="alert" className="form-alert">
                {t('friends.problems.inviteExpired')}
              </p>
            ) : signedIn ? (
              <Form method="post">
                <button type="submit" className="button button--primary">
                  {accepting ? t('friends.invitePage.accepting') : t('friends.invitePage.accept')}
                </button>
              </Form>
            ) : (
              <div className="invite-card__guest">
                <p>{t('friends.invitePage.signInFirst')}</p>
                <Link className="button button--primary" to={`${paths.register}?${back}`}>
                  {t('nav.register')}
                </Link>
                <Link className="button" to={`${paths.login}?${back}`}>
                  {t('nav.login')}
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </AuthShell>
  );
}
