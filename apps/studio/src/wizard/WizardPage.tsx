import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';

/** Start of the guided wizard; A16 builds the questions and templates. */
export function WizardPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('wizard.title'));

  return (
    <div className="wizard">
      <div className="wizard__card enter">
        <PageHeading>{t('wizard.title')}</PageHeading>
        <p>{t('wizard.intro')}</p>
      </div>
    </div>
  );
}
