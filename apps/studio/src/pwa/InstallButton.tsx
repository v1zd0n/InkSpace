import { announce } from '@ssb/a11y';
import { MonitorDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { install, useInstall } from './install';

/**
 * "Инсталирай като приложение": only where the browser offers it (useInstall). The browser's own
 * dialog asks; what happened is said after.
 */
export function InstallButton() {
  const { t } = useTranslation();
  const offer = useInstall((state) => state.offer);
  if (!offer) return null;
  return (
    <button
      type="button"
      className="button button--ghost"
      onClick={async () => {
        const outcome = await install();
        if (outcome === 'accepted') announce(t('install.done'));
        if (outcome === 'dismissed') announce(t('install.dismissed'));
      }}
    >
      <MonitorDown className="icon" aria-hidden="true" />
      {t('install.button')}
    </button>
  );
}
