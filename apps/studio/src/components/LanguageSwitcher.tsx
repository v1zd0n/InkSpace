import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { defaultLanguage, isLanguage, languages, setLanguage } from '../i18n';

export function LanguageSwitcher() {
  const { t, i18n } = useTranslation();
  const id = useId();
  const current = isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : defaultLanguage;

  return (
    <div className="language-switcher">
      <label htmlFor={id}>{t('language.label')}</label>
      <select
        id={id}
        value={current}
        onChange={(event) => {
          const language = event.target.value;
          if (isLanguage(language)) void setLanguage(language);
        }}
      >
        {languages.map((language) => (
          // Each language is named in itself, so lang tells screen readers how to say it.
          <option key={language} value={language} lang={language}>
            {t(`language.${language}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
