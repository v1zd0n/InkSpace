import { announce } from '@ssb/a11y';
import { Sparkles } from 'lucide-react';
import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { suggestAltText, uploadMedia } from '../api/blog';
import { PaintDialog } from './PaintDialog';

/** Where the painting goes: into the picture that is selected, or as a new picture. */
export type PlaceTarget = 'selected' | 'new';

export interface PlaceChoice {
  url: string;
  alt: string;
  decorative: boolean;
  target: PlaceTarget;
}

type Upload = { kind: 'uploading' } | { kind: 'ready'; url: string } | { kind: 'failed' };

/**
 * Puts the painting on the page as a picture. It is uploaded as soon as the dialog opens; the
 * description is required (it is what screen readers say) unless the picture is only decoration,
 * and AI can suggest it for the author to read and correct.
 */
export function PlaceDialog({
  open,
  projectId,
  selectedImage,
  context,
  picture,
  onPlace,
  onClose,
}: {
  open: boolean;
  projectId: string;
  /** The name of the selected picture block of the page, if one is selected. */
  selectedImage: string | null;
  /** Words about the page, for the suggested description. */
  context: string;
  picture(): Promise<Blob | null>;
  onPlace(choice: PlaceChoice): void;
  onClose(): void;
}) {
  const { t, i18n } = useTranslation();
  const [upload, setUpload] = useState<Upload>({ kind: 'uploading' });
  const [target, setTarget] = useState<PlaceTarget>(selectedImage ? 'selected' : 'new');
  const [alt, setAlt] = useState('');
  const [decorative, setDecorative] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [problem, setProblem] = useState('');
  const altRef = useRef<HTMLTextAreaElement>(null);
  const altId = useId();
  const decorativeId = useId();
  const problemId = useId();
  const targetName = useId();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      try {
        const blob = await picture();
        if (!blob) throw new Error('empty');
        const extension = blob.type === 'image/webp' ? 'webp' : 'png';
        const media = await uploadMedia(projectId, blob, `painting.${extension}`);
        if (cancelled) return;
        setUpload({ kind: 'ready', url: media.url });
        announce(t('paint.place.uploaded'));
      } catch {
        if (cancelled) return;
        setUpload({ kind: 'failed' });
        announce(t('paint.place.uploadFailed'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, attempt, picture, projectId, t]);

  const suggest = async () => {
    if (upload.kind !== 'ready') return;
    setSuggesting(true);
    try {
      const text = await suggestAltText(
        projectId,
        upload.url,
        context,
        i18n.language === 'en' ? 'en' : 'bg',
      );
      setAlt(text);
      setProblem('');
      announce(t('paint.place.suggested', { alt: text }));
      altRef.current?.focus();
    } catch {
      setProblem(t('paint.place.suggestFailed'));
      announce(t('paint.place.suggestFailed'));
    } finally {
      setSuggesting(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (upload.kind !== 'ready') return;
    if (!decorative && !alt.trim()) {
      setProblem(t('paint.place.noAlt'));
      altRef.current?.focus();
      return;
    }
    onPlace({
      url: upload.url,
      alt: decorative ? '' : alt.trim(),
      decorative,
      target: selectedImage ? target : 'new',
    });
  };

  return (
    <PaintDialog
      open={open}
      title={t('paint.place.title')}
      description={t('paint.place.intro')}
      onClose={onClose}
      className="paint-place"
    >
      <form onSubmit={submit} noValidate>
        <p role="status" className="paint-place__status">
          {upload.kind === 'uploading'
            ? t('paint.place.uploading')
            : upload.kind === 'ready'
              ? t('paint.place.ready')
              : t('paint.place.uploadFailed')}
        </p>
        {upload.kind === 'failed' && (
          <button
            type="button"
            className="button"
            onClick={() => {
              setUpload({ kind: 'uploading' });
              setAttempt(attempt + 1);
            }}
          >
            {t('paint.place.retry')}
          </button>
        )}

        <fieldset className="field paint-place__where">
          <legend className="field__label">{t('paint.place.where')}</legend>
          <label className="paint-place__option">
            <input
              type="radio"
              name={targetName}
              checked={target === 'selected' && selectedImage !== null}
              disabled={!selectedImage}
              onChange={() => setTarget('selected')}
            />
            {selectedImage
              ? t('paint.place.selected', { name: selectedImage })
              : t('paint.place.noSelected')}
          </label>
          <label className="paint-place__option">
            <input
              type="radio"
              name={targetName}
              checked={target === 'new' || selectedImage === null}
              onChange={() => setTarget('new')}
            />
            {t('paint.place.new')}
          </label>
        </fieldset>

        <div className="field__switch">
          <input
            id={decorativeId}
            type="checkbox"
            role="switch"
            className="field__switch-input"
            checked={decorative}
            onChange={(event) => setDecorative(event.target.checked)}
          />
          <label htmlFor={decorativeId} className="field__label">
            {t('paint.place.decorative')}
          </label>
        </div>

        {!decorative && (
          <div className="field">
            <label htmlFor={altId} className="field__label">
              {t('paint.place.alt')}
            </label>
            <p className="field__hint">{t('paint.place.altHint')}</p>
            <textarea
              ref={altRef}
              id={altId}
              className="field__input"
              rows={3}
              maxLength={250}
              value={alt}
              aria-invalid={problem === t('paint.place.noAlt') || undefined}
              aria-describedby={problem ? problemId : undefined}
              onChange={(event) => setAlt(event.target.value)}
            />
            <button
              type="button"
              className="button button--small"
              disabled={upload.kind !== 'ready' || suggesting}
              onClick={() => void suggest()}
            >
              <Sparkles className="icon" aria-hidden="true" />
              {t(suggesting ? 'paint.place.suggesting' : 'paint.place.suggest')}
            </button>
          </div>
        )}
        {problem && (
          <p id={problemId} className="field__error" role="alert">
            {problem}
          </p>
        )}

        <div className="dialog__actions">
          <button type="button" className="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="button button--primary"
            disabled={upload.kind !== 'ready'}
          >
            {t('paint.place.submit')}
          </button>
        </div>
      </form>
    </PaintDialog>
  );
}
