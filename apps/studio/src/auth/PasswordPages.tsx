import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Form,
  Link,
  type LoaderFunctionArgs,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { TextField } from '../components/TextField';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { paths } from '../paths';
import { safeRedirectPath } from '../session/safeRedirect';
import { useSessionStore } from '../session/sessionStore';
import { currentAccount } from '../supabase/auth';
import { supabase } from '../supabase/client';
import { keepGitHubToken } from '../supabase/github';
import type { forgotPasswordAction, resetPasswordAction } from './actions';
import { FormAlert, useFieldError, useFocusFirstInvalidField } from './AuthForm';
import { AuthShell } from './AuthShell';

/** A message that takes the focus when it appears, so screen readers read it at once. */
function DoneMessage({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1} role="status" className="auth-card__done">
      {children}
    </div>
  );
}

/** /forgot-password: the e-mail with a link to a new password. */
export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const result = useActionData<typeof forgotPasswordAction>();
  const submitting = useNavigation().state === 'submitting';
  const formRef = useFocusFirstInvalidField(result);
  const fieldError = useFieldError(result);
  useDocumentTitle(t('auth.forgot.title'));

  return (
    <AuthShell>
      <div className="auth-card">
        <PageHeading>{t('auth.forgot.title')}</PageHeading>
        {result?.done ? (
          <DoneMessage>
            <p>{t('auth.forgot.sent', { email: result.values.email })}</p>
            <p>
              <Link to={paths.login}>{t('auth.forgot.back')}</Link>
            </p>
          </DoneMessage>
        ) : (
          <>
            <p className="auth-card__intro">{t('auth.forgot.intro')}</p>
            <FormAlert result={result} />
            <Form method="post" noValidate ref={formRef} className="form">
              <TextField
                name="email"
                type="email"
                label={t('auth.fields.email')}
                autoComplete="email"
                required
                defaultValue={result?.values.email}
                error={fieldError('email')}
              />
              <button type="submit" className="button button--primary">
                {submitting ? t('auth.forgot.submitting') : t('auth.forgot.submit')}
              </button>
            </Form>
            <p className="auth-card__switch">
              <Link to={paths.login}>{t('auth.forgot.back')}</Link>
            </p>
          </>
        )}
      </div>
    </AuthShell>
  );
}

/** The link of the e-mail signs the person in; without a session it is old or used. */
export async function resetPasswordLoader() {
  const account = await currentAccount();
  if (account) useSessionStore.getState().setAccount(account);
  return { signedIn: Boolean(account) };
}

/** /reset-password: a new password after the link of the e-mail. */
export function ResetPasswordPage() {
  const { t } = useTranslation();
  const { signedIn } = useLoaderData<typeof resetPasswordLoader>();
  const result = useActionData<typeof resetPasswordAction>();
  const submitting = useNavigation().state === 'submitting';
  const formRef = useFocusFirstInvalidField(result);
  const fieldError = useFieldError(result);
  useDocumentTitle(t('auth.reset.title'));

  return (
    <AuthShell>
      <div className="auth-card">
        <PageHeading>{t('auth.reset.title')}</PageHeading>
        {!signedIn ? (
          <>
            <p role="alert" className="form-alert">
              {t('auth.reset.noSession')}
            </p>
            <p className="auth-card__switch">
              <Link to={paths.forgotPassword}>{t('auth.reset.again')}</Link>
            </p>
          </>
        ) : result?.done ? (
          <DoneMessage>
            <p>{t('auth.reset.done')}</p>
            <p>
              <Link to={paths.projects}>{t('auth.reset.toProjects')}</Link>
            </p>
          </DoneMessage>
        ) : (
          <>
            <p className="auth-card__intro">{t('auth.reset.intro')}</p>
            <FormAlert result={result} />
            <Form method="post" noValidate ref={formRef} className="form">
              <TextField
                name="password"
                type="password"
                label={t('auth.fields.newPassword')}
                autoComplete="new-password"
                required
                hint={t('auth.fields.newPasswordHint')}
                error={fieldError('password')}
              />
              <button type="submit" className="button button--primary">
                {submitting ? t('auth.reset.submitting') : t('auth.reset.submit')}
              </button>
            </Form>
          </>
        )}
      </div>
    </AuthShell>
  );
}

/**
 * /auth/callback: Google or GitHub sent the person back with a code, which supabase-js exchanges
 * for a session by itself; then on to where they wanted to go.
 */
export async function authCallbackLoader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  if (url.searchParams.has('error')) {
    // Somebody already signed in only wanted to connect GitHub: back to where they were.
    const back = new URL(safeRedirectPath(url.searchParams.get('redirectTo')), url.origin);
    if (!back.searchParams.has('github') || !(await currentAccount())) return { failed: true };
    back.searchParams.set('github', 'failed');
    throw redirect(`${back.pathname}${back.search}`);
  }
  // GitHub's own token comes only now (for "Създай GitHub репо"); it is kept for this tab.
  keepGitHubToken((await supabase().auth.getSession()).data.session);
  const account = await currentAccount();
  if (!account) return { failed: true };
  useSessionStore.getState().setAccount(account);
  throw redirect(safeRedirectPath(url.searchParams.get('redirectTo')));
}

export function AuthCallbackPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('auth.callback.title'));
  return (
    <AuthShell>
      <div className="auth-card">
        <PageHeading>{t('auth.callback.title')}</PageHeading>
        <p role="alert" className="form-alert">
          {t('auth.callback.failed')}
        </p>
        <p className="auth-card__switch">
          <Link to={paths.login}>{t('auth.callback.back')}</Link>
        </p>
      </div>
    </AuthShell>
  );
}
