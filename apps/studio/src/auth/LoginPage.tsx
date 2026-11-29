import { useTranslation } from 'react-i18next';
import { Form, Link, useActionData, useLocation, useNavigation } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { TextField } from '../components/TextField';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { usePageMeta } from '../seo/usePageMeta';
import { paths } from '../paths';
import type { loginAction } from './actions';
import { FormAlert, useFieldError, useFocusFirstInvalidField } from './AuthForm';
import { AuthShell } from './AuthShell';
import { ProviderButtons } from './ProviderButtons';

export function LoginPage() {
  const { t } = useTranslation();
  const result = useActionData<typeof loginAction>();
  const submitting = useNavigation().state === 'submitting';
  const { search } = useLocation();
  const formRef = useFocusFirstInvalidField(result);
  const fieldError = useFieldError(result);
  useDocumentTitle(t('auth.login.title'));
  usePageMeta({ description: t('auth.login.intro') });

  return (
    <AuthShell>
      <div className="auth-card">
        <PageHeading>{t('auth.login.title')}</PageHeading>
        <p className="auth-card__intro">{t('auth.login.intro')}</p>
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
          <TextField
            name="password"
            type="password"
            label={t('auth.fields.password')}
            autoComplete="current-password"
            required
            error={fieldError('password')}
          />
          <button type="submit" className="button button--primary">
            {submitting ? t('auth.login.submitting') : t('auth.login.submit')}
          </button>
        </Form>
        <p className="auth-card__forgot">
          <Link to={paths.forgotPassword}>{t('auth.login.forgot')}</Link>
        </p>
        <ProviderButtons />
        <p className="auth-card__switch">
          {t('auth.login.noAccount')}{' '}
          <Link to={{ pathname: paths.register, search }}>{t('auth.login.registerLink')}</Link>
        </p>
      </div>
    </AuthShell>
  );
}
