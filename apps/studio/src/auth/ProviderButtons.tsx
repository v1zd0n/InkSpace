import { announce } from '@ssb/a11y';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { safeRedirectPath } from '../session/safeRedirect';
import { callbackUrl, type Provider, providerSignInUrl } from '../supabase/auth';
import { markGitHubSignIn } from '../supabase/github';

const providers: { id: Provider; name: string }[] = [
  { id: 'google', name: 'Google' },
  { id: 'github', name: 'GitHub' },
];

/**
 * Sign-in with Google or GitHub: the page goes to the provider and comes back to /auth/callback,
 * then on to where the person wanted to go. Says what happens, for screen readers too.
 */
export function ProviderButtons({ go = (url: string) => window.location.assign(url) }) {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const [opening, setOpening] = useState<Provider | null>(null);
  const [failed, setFailed] = useState(false);

  const open = async (provider: Provider, name: string) => {
    setOpening(provider);
    setFailed(false);
    announce(t('auth.providers.opening', { provider: name }));
    try {
      const next = safeRedirectPath(searchParams.get('redirectTo'));
      // Signing in with GitHub allows repositories at once, so a site's is made with one button.
      const scopes = provider === 'github' ? 'public_repo' : undefined;
      const back = callbackUrl(window.location.origin, next);
      const url = await providerSignInUrl(provider, back, scopes);
      if (scopes) markGitHubSignIn(scopes);
      go(url);
    } catch {
      setOpening(null);
      setFailed(true);
    }
  };

  return (
    <div className="auth-providers">
      <p className="auth-providers__or">{t('auth.providers.or')}</p>
      {failed && (
        <p role="alert" className="form-alert">
          {t('auth.errors.providerFailed')}
        </p>
      )}
      <ul className="auth-providers__list">
        {providers.map(({ id, name }) => (
          <li key={id}>
            <button
              type="button"
              className="button auth-providers__button"
              aria-disabled={opening !== null}
              onClick={() => {
                if (opening === null) void open(id, name);
              }}
            >
              {opening === id
                ? t('auth.providers.openingShort', { provider: name })
                : t('auth.providers.continue', { provider: name })}
            </button>
          </li>
        ))}
      </ul>
      <p className="field__hint">{t('auth.providers.githubHint')}</p>
    </div>
  );
}
