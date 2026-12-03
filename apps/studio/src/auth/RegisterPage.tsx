import { useTranslation } from 'react-i18next';
import { Form, Link, useActionData, useLocation, useNavigation } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { TextField } from '../components/TextField';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { usePageMeta } from '../seo/usePageMeta';
import { paths } from '../paths';
import type { registerAction } from './actions';
import { FormAlert, useFieldError, useFocusFirstInvalidField } from './AuthForm';
import { AuthShell } from './AuthShell';
import { ProviderButtons } from './ProviderButtons';

export function RegisterPage() {
  const { t } = useTranslation();
  const result = useActionData<typeof registerAction>();
  const submitting = useNavigation().state === 'submitting';
  const { search } = useLocation();
  const formRef = useFocusFirstInvalidField(result);
  const fieldError = useFieldError(result);
  useDocumentTitle(t('auth.register.title'));
  usePageMeta({ description: t('auth.register.description') });

  return (
    <AuthShell>
      <div className="auth-card">
        <PageHeading>{t('auth.register.title')}</PageHeading>
        <p className="auth-card__intro">{t('auth.register.intro')}</p>
        <FormAlert result={result} />
        <Form method="post" noValidate ref={formRef} className="form">
          <TextField
            name="name"
            label={t('auth.fields.name')}
            autoComplete="name"
            required
            defaultValue={result?.values.name}
            error={fieldError('name')}
          />
          <TextField
            name="username"
            label={t('auth.fields.username')}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            hint={t('auth.fields.usernameHint')}
            defaultValue={result?.values.username}
            error={fieldError('username')}
          />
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
            autoComplete="new-password"
            required
            hint={t('auth.fields.newPasswordHint')}
            error={fieldError('password')}
          />
          <p className="field__hint">
            {t('legal.registerNote')} <Link to={paths.terms}>{t('legal.registerTerms')}</Link>{' '}
            {t('legal.registerAnd')} <Link to={paths.privacy}>{t('legal.registerPrivacy')}</Link>.
          </p>
          <button type="submit" className="button button--primary">
            {submitting ? t('auth.register.submitting') : t('auth.register.submit')}
          </button>
        </Form>
        <ProviderButtons />
        <p className="auth-card__switch">
          {t('auth.register.haveAccount')}{' '}
          <Link to={{ pathname: paths.login, search }}>{t('auth.register.loginLink')}</Link>
        </p>
      </div>
    </AuthShell>
  );
}
