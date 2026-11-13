import { announce } from '@ssb/a11y';
import { ImageUp, Sparkles } from 'lucide-react';
import {
  type ChangeEvent,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { suggestAltText, uploadMedia } from '../api/blog';
import { ApiError } from '../api/client';
import { preparePhoto } from '../api/photo';
import { useOnline } from '../utils/useOnline';
import { useModal } from './useModal';
import { MediaPicker } from '../workspace/MediaPicker';

/** Pictures for posts go smaller first: quicker to send, and enough for a page. */
export const maxPictureSide = 1600;

/** A picture of a post: where it is, its description, and whether it is only decoration. */
export interface ChosenImage {
  src: string;
  alt: string;
  decorative: boolean;
}

/** What voice commands can do in the dialog. */
export interface ImageDialogControls {
  /** Asks for a suggested description; returns the words to say about it. */
  suggest(): Promise<string>;
  /** Puts the picture in, or says what is still missing. */
  insert(): { inserted: ChosenImage } | { problem: string };
}

type Upload =
  | { kind: 'none' }
  | { kind: 'uploading'; preview: string }
  | { kind: 'ready'; preview: string; url: string }
  | { kind: 'failed'; preview: string | null; problem: 'unsupported_type' | 'too_large' | 'other' };

interface ImageDialogProps {
  projectId: string;
  /** The post's title and the start of its text, for a fitting suggested description. */
  context: string;
  /** A picture already in the post, to describe (or replace); null for a new one. */
  existing?: ChosenImage | null;
  /** Why it opened by itself: publishing needs this picture described first. */
  reason?: 'publish' | null;
  onInsert(image: ChosenImage): void;
  onClose(): void;
  /** For voice commands while the dialog is open. */
  controls?: Ref<ImageDialogControls | null>;
}

/**
 * A picture for a post (A25): the picture, uploaded at once; its description for people who
 * cannot see it – required, unless the picture is only decoration – with a suggestion from AI
 * that the author reads and corrects; then "Сложи снимката". For a picture already in the post,
 * the same dialog changes its description.
 */
export function ImageDialog({
  projectId,
  context,
  existing = null,
  reason = null,
  onInsert,
  onClose,
  controls,
}: ImageDialogProps) {
  const { t, i18n } = useTranslation();
  const ref = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<Upload>(() =>
    existing ? { kind: 'ready', preview: existing.src, url: existing.src } : { kind: 'none' },
  );
  const [alt, setAlt] = useState(existing?.alt ?? '');
  const [decorative, setDecorative] = useState(existing?.decorative ?? false);
  const [suggested, setSuggested] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const online = useOnline();
  const titleId = useId();
  const reasonId = useId();
  const altId = useId();
  const altHelpId = useId();
  const problemId = useId();
  const decorativeId = useId();
  useModal(ref, existing && !existing.decorative ? 'textarea' : '.image-dialog__pick');

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setUpload({ kind: 'uploading', preview });
    setProblem(null);
    announce(t('blog.image.uploading'));
    try {
      // Photos go smaller; PNG and GIF stay as they are (transparency, animation).
      const picture =
        file.type === 'image/jpeg' || file.type === 'image/webp'
          ? await preparePhoto(file, maxPictureSide)
          : file;
      const name =
        picture.type === file.type ? file.name : `${file.name.replace(/\.[^.]*$/, '')}.jpg`;
      const media = await uploadMedia(projectId, picture, name);
      setUpload({ kind: 'ready', preview, url: media.url });
      announce(t('blog.image.uploaded'));
    } catch (error) {
      const code =
        error instanceof ApiError &&
        (error.code === 'unsupported_type' || error.code === 'too_large')
          ? error.code
          : 'other';
      setUpload({ kind: 'failed', preview, problem: code });
      announce(t(`blog.image.problems.${code}`));
    }
  };

  /** A suggested description from AI into the field; returns the words to say about it. */
  const suggest = async (): Promise<string> => {
    if (upload.kind !== 'ready') return t('blog.image.problems.noPicture');
    if (decorative) return t('blog.image.decorativeNoAlt');
    if (!online) return t('blog.image.suggestOffline');
    setSuggesting(true);
    try {
      const text = await suggestAltText(
        projectId,
        upload.url,
        context,
        i18n.language === 'en' ? 'en' : 'bg',
      );
      setAlt(text);
      setSuggested(true);
      setProblem(null);
      return t('blog.image.suggested', { alt: text });
    } catch {
      setProblem(t('blog.image.suggestFailed'));
      return t('blog.image.suggestFailed');
    } finally {
      setSuggesting(false);
    }
  };

  const insert = (): { inserted: ChosenImage } | { problem: string } => {
    if (upload.kind !== 'ready') {
      const missing = t('blog.image.problems.noPicture');
      setProblem(missing);
      return { problem: missing };
    }
    if (!decorative && !alt.trim()) {
      const missing = t('blog.image.problems.noAlt');
      setProblem(missing);
      ref.current?.querySelector<HTMLTextAreaElement>('textarea')?.focus();
      return { problem: missing };
    }
    const image = { src: upload.url, alt: decorative ? '' : alt.trim(), decorative };
    onInsert(image);
    return { inserted: image };
  };

  useImperativeHandle(controls, () => ({ suggest, insert }));

  const preview = upload.kind === 'none' ? null : upload.preview;
  // A picture chosen from a file is let go when another one comes, or the dialog closes.
  useEffect(
    () => () => {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={reason ? reasonId : undefined}
      className="dialog post-dialog image-dialog"
      onCancel={(event) => {
        // A file chooser closed without a file says "cancel" too, and it bubbles up from its
        // input; only the dialog's own (Escape) closes the dialog.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t(existing ? 'blog.image.editTitle' : 'blog.image.title')}
      </h2>
      <MediaPicker
        projectId={projectId}
        onChoose={(image) => {
          setUpload({ kind: 'ready', preview: image.src, url: image.src });
          setAlt(image.alt);
          setDecorative(image.decorative);
          setProblem(null);
        }}
      />
      {reason === 'publish' && (
        <p id={reasonId} className="image-dialog__reason">
          {t('blog.image.publishReason')}
        </p>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        aria-label={t('blog.image.file')}
        hidden
        onChange={(event) => void choose(event)}
      />
      <button
        type="button"
        className="button image-dialog__pick"
        onClick={() => fileRef.current?.click()}
      >
        <ImageUp className="icon" aria-hidden="true" />
        {t(preview ? 'blog.image.another' : 'blog.image.choose')}
      </button>
      {preview && (
        <img src={preview} alt={t('blog.image.previewAlt')} className="image-dialog__preview" />
      )}
      {upload.kind === 'uploading' && <p role="status">{t('blog.image.uploading')}</p>}
      {upload.kind === 'failed' && (
        <p className="field__error" role="alert">
          {t(`blog.image.problems.${upload.problem}`)}
        </p>
      )}

      <div className="field">
        <label htmlFor={altId} className="field__label">
          {t('blog.image.alt')}
        </label>
        <p id={altHelpId} className="field__hint">
          {t(suggested ? 'blog.image.altSuggested' : 'blog.image.altHelp')}
        </p>
        <textarea
          id={altId}
          className="field__input"
          rows={3}
          maxLength={250}
          value={alt}
          disabled={decorative}
          aria-required={!decorative}
          aria-invalid={(problem !== null && !decorative && !alt.trim()) || undefined}
          aria-describedby={`${altHelpId}${problem ? ` ${problemId}` : ''}`}
          onChange={(event) => {
            setAlt(event.target.value);
            setProblem(null);
          }}
        />
      </div>
      <button
        type="button"
        className="button"
        disabled={upload.kind !== 'ready' || decorative || suggesting || !online}
        onClick={() => void suggest().then((message) => announce(message))}
      >
        <Sparkles className="icon" aria-hidden="true" />
        {t(suggesting ? 'blog.image.suggesting' : 'blog.image.suggest')}
      </button>
      <div className="field__switch">
        <input
          id={decorativeId}
          type="checkbox"
          role="switch"
          className="field__switch-input"
          checked={decorative}
          onChange={(event) => {
            setDecorative(event.target.checked);
            setProblem(null);
          }}
        />
        <label htmlFor={decorativeId} className="field__label">
          {t('blog.image.decorative')}
        </label>
      </div>
      {problem && (
        <p id={problemId} className="field__error" role="alert">
          {problem}
        </p>
      )}
      <div className="dialog__actions">
        <button type="button" className="button button--ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button type="button" className="button button--primary" onClick={() => insert()}>
          {t(existing ? 'blog.image.save' : 'blog.image.insert')}
        </button>
      </div>
    </dialog>
  );
}
