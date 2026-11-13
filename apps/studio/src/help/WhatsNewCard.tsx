import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Snail } from '../art/snail/Snail';
import { paths } from '../paths';
import { markWhatsNewSeen, whatsNew, whatsNewUnseen } from './whatsNew';

/** The points of what is new, as a list (on the card and in the help). */
export function WhatsNewList() {
  const { t } = useTranslation();
  return (
    <ul className="whats-new__list">
      {whatsNew.items.map((item) => (
        <li key={item}>{t(`help.whatsNew.items.${item}`)}</li>
      ))}
    </ul>
  );
}

/**
 * "Какво ново" at the top of the projects, once per version. It is a part of the page, not a
 * dialog: it takes no focus and hides nothing; "Разбрах" puts it away and focus goes to the
 * heading of the page.
 */
export function WhatsNewCard() {
  const { t } = useTranslation();
  const titleId = useId();
  const [open, setOpen] = useState(() => whatsNewUnseen());
  if (!open) return null;

  const close = () => {
    markWhatsNewSeen();
    setOpen(false);
    document.querySelector<HTMLElement>('h1[tabindex="-1"]')?.focus();
  };

  return (
    <section className="whats-new enter" aria-labelledby={titleId}>
      <Snail className="whats-new__snail" feeling="clapping" />
      <div className="whats-new__body">
        <h2 id={titleId} className="whats-new__title">
          {t('help.whatsNew.title')}
        </h2>
        <WhatsNewList />
        <div className="whats-new__actions">
          <button type="button" className="button button--small" onClick={close}>
            {t('help.whatsNew.close')}
          </button>
          <Link to={paths.help}>{t('help.whatsNew.more')}</Link>
        </div>
      </div>
    </section>
  );
}
