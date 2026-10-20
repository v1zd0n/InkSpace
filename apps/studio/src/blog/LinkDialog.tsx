import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useModal } from './useModal';

/** Whether an address can be a link in a post: a web page, an email, a phone, or the site itself. */
export function linkProblem(address: string): 'empty' | 'unsafe' | null {
  const value = address.trim();
  if (!value) return 'empty';
  if (
    /^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:\+?[\d\s()-]+|\/[^\s]*|#[^\s]*)$/i.test(value)
  ) {
    return null;
  }
  return 'unsafe';
}

/** An address as people write it: "primer.bg" becomes "https://primer.bg". */
export function normalizeLink(address: string): string {
  const value = address.trim();
  if (/^[a-z][a-z0-9+.-]*:|^[/#]/i.test(value)) return value;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
  return `https://${value}`;
}

interface LinkDialogProps {
  /** The link where the cursor is, if any. */
  current: string | null;
  /** Whether text is selected; without it the link needs words of its own. */
  hasSelection: boolean;
  onApply(href: string, text: string | null): void;
  onRemove(): void;
  onClose(): void;
}

/** Adds, changes or removes a link: the address (checked), and words when nothing is selected. */
export function LinkDialog({ current, hasSelection, onApply, onRemove, onClose }: LinkDialogProps) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const [address, setAddress] = useState(current ?? '');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<'empty' | 'unsafe' | 'noText' | null>(null);
  const titleId = useId();
  const addressId = useId();
  const textId = useId();
  const problemId = useId();
  useModal(ref, 'input');

  const apply = () => {
    const href = normalizeLink(address);
    const found = linkProblem(href);
    if (found) return setProblem(found);
    if (!hasSelection && !current && !text.trim()) return setProblem('noText');
    onApply(href, hasSelection || current ? null : text.trim());
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="dialog post-dialog"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t(current ? 'blog.link.editTitle' : 'blog.link.title')}
      </h2>
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
      >
        <div className="field">
          <label htmlFor={addressId} className="field__label">
            {t('blog.link.address')}
          </label>
          <input
            id={addressId}
            className="field__input"
            value={address}
            inputMode="url"
            autoComplete="url"
            aria-invalid={problem === 'empty' || problem === 'unsafe' || undefined}
            aria-describedby={problem === 'empty' || problem === 'unsafe' ? problemId : undefined}
            onChange={(event) => {
              setAddress(event.target.value);
              setProblem(null);
            }}
          />
        </div>
        {!hasSelection && !current && (
          <div className="field">
            <label htmlFor={textId} className="field__label">
              {t('blog.link.text')}
            </label>
            <input
              id={textId}
              className="field__input"
              value={text}
              aria-invalid={problem === 'noText' || undefined}
              aria-describedby={problem === 'noText' ? problemId : undefined}
              onChange={(event) => {
                setText(event.target.value);
                setProblem(null);
              }}
            />
          </div>
        )}
        {problem && (
          <p id={problemId} className="field__error" role="alert">
            {t(`blog.link.problems.${problem}`)}
          </p>
        )}
        <div className="dialog__actions">
          {current && (
            <button type="button" className="button" onClick={onRemove}>
              {t('blog.link.remove')}
            </button>
          )}
          <button type="button" className="button button--ghost" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="button button--primary">
            {t('blog.link.apply')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
