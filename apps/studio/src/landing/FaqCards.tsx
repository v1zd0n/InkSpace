import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export const faqItems = ['html', 'keyboard', 'photo', 'ai', 'publish', 'open'] as const;
export type FaqItem = (typeof faqItems)[number];

/**
 * Which card is open after one of them opened or closed: opening a card closes the one open
 * before it, closing the open card leaves none open, and a card closing because another opened
 * changes nothing.
 */
export function afterToggle(open: FaqItem | null, card: FaqItem, opened: boolean): FaqItem | null {
  if (opened) return card;
  return open === card ? null : open;
}

/**
 * The common questions on index cards. They open like any disclosure (Enter or Space on the
 * question), one at a time: opening another question closes the one that was open.
 */
export function FaqCards() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<FaqItem | null>(null);

  return (
    <div className="faq__cards">
      {faqItems.map((key, index) => (
        <details
          key={key}
          className={`faq-card faq-card--${index % 3}`}
          open={open === key}
          onToggle={(event) => {
            const opened = event.currentTarget.open;
            setOpen((current) => afterToggle(current, key, opened));
          }}
        >
          <summary className="faq-card__question">{t(`landing.faq.items.${key}.q`)}</summary>
          <p className="faq-card__answer">{t(`landing.faq.items.${key}.a`)}</p>
        </details>
      ))}
    </div>
  );
}
