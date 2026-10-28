import { announce } from '@ssb/a11y';
import { type Sketch, sketchSummary } from '@ssb/sketch';
import { Camera, ImageUp } from 'lucide-react';
import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError } from '../api/client';
import { maxPhotoBytes, type PhotoSketch, preparePhoto, readSketchPhoto } from '../api/photo';
import { useFocusWrap } from '../components/useFocusWrap';
import { useMediaQuery } from '../utils/useMediaQuery';
import { newSketchId } from './SketchBoard';
import { describeSketch } from './sketchTexts';
import { DrawnIcon } from '../art/DrawnIcon';

const errorCodes = [
  'unsupported_type',
  'too_large',
  'not_an_image',
  'vision_unavailable',
  'offline',
  'other',
] as const;
type ErrorCode = (typeof errorCodes)[number];

type Stage =
  | { kind: 'choose' }
  | { kind: 'reading'; preview: string }
  | { kind: 'result'; preview: string; reading: PhotoSketch }
  | { kind: 'error'; preview: string | null; code: ErrorCode; file: File | null };

const tips = ['tip1', 'tip2', 'tip3'] as const;
const modes = ['replace', 'add'] as const;
/** Problems that may pass, so the same photo can be sent again. */
const passing: readonly ErrorCode[] = ['vision_unavailable', 'offline', 'other'];
/** The camera, on phones and tablets; files, everywhere. */
const takesPhotos = '(pointer: coarse)';
const cameraAccept = 'image/*';
const fileAccept = 'image/jpeg,image/png,image/webp,image/*';

/** The code of a failed reading, as one of the problems the dialog explains. */
export function photoProblem(error: unknown, online: boolean): ErrorCode {
  if (!online) return 'offline';
  if (error instanceof ApiError && (errorCodes as readonly string[]).includes(error.code)) {
    return error.code as ErrorCode;
  }
  return 'other';
}

/**
 * The photo's strokes on the sheet: instead of what is there, or added to it. New ids, so they
 * never clash with strokes drawn on the screen.
 */
export function placePhoto(sheet: Sketch, photo: Sketch, mode: 'replace' | 'add'): Sketch {
  const batch = newSketchId('f');
  const strokes = photo.strokes.map((stroke, index) => ({
    ...stroke,
    id: `${batch}-${index + 1}`,
  }));
  return mode === 'add'
    ? { ...sheet, strokes: [...sheet.strokes, ...strokes] }
    : { ...sheet, strokes, shapes: [] };
}

interface PhotoDialogProps {
  projectId: string;
  sheet: Sketch;
  onPlace(next: Sketch): void;
  onClose(): void;
}

function PhotoDialog({ projectId, sheet, onPlace, onClose }: PhotoDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const outcomeRef = useRef<HTMLHeadingElement>(null);
  const reading = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'choose' });
  const [mode, setMode] = useState<'replace' | 'add'>('replace');
  // Only phones and tablets can take the photo here; elsewhere both would open the files.
  const canTakePhoto = useMediaQuery(takesPhotos);
  const titleId = useId();
  const introId = useId();
  const modeName = useId();
  useFocusWrap(dialogRef, true);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('.photo-dialog__pick')?.focus();
    return () => {
      reading.current?.abort();
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  // A new photo's picture replaces the old one, which is let go.
  const preview = stage.kind === 'choose' ? null : stage.preview;
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  // The outcome is read out by moving focus to its heading.
  useEffect(() => {
    if (stage.kind === 'result' || stage.kind === 'error') outcomeRef.current?.focus();
  }, [stage.kind]);

  const found = (result: PhotoSketch) =>
    result.marks === 0
      ? t('sketch.photo.nothing')
      : t(result.sheet.found ? 'sketch.photo.found' : 'sketch.photo.foundWithoutSheet', {
          count: result.marks,
        });

  const read = async (file: File) => {
    reading.current?.abort();
    const abort = new AbortController();
    reading.current = abort;
    const picture = URL.createObjectURL(file);
    const fail = (code: ErrorCode) => {
      setStage({ kind: 'error', preview: picture, code, file });
      announce(t(`sketch.photo.errors.${code}`));
    };
    setStage({ kind: 'reading', preview: picture });
    announce(t('sketch.photo.reading'));
    if (!navigator.onLine) return fail('offline');
    try {
      const photo = await preparePhoto(file);
      if (photo.size > maxPhotoBytes) return fail('too_large');
      const result = await readSketchPhoto(projectId, photo, abort.signal);
      if (abort.signal.aborted) return;
      setStage({ kind: 'result', preview: picture, reading: result });
      announce(found(result));
    } catch (error) {
      if (!abort.signal.aborted) fail(photoProblem(error, navigator.onLine));
    }
  };

  const pick = (input: HTMLInputElement | null) => {
    input?.click();
  };

  const chosen = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared, so choosing the same photo again still counts as a choice.
    event.target.value = '';
    if (file) void read(file);
  };

  const sheetHasDrawing = sheet.strokes.length > 0 || sheet.shapes.length > 0;

  const place = () => {
    if (stage.kind !== 'result') return;
    onPlace(placePhoto(sheet, stage.reading.sketch, sheetHasDrawing ? mode : 'replace'));
    announce(t('sketch.photo.placed', { count: stage.reading.marks }));
    onClose();
  };

  const pickers = (
    <div className="photo-dialog__pickers">
      {canTakePhoto && (
        <button
          type="button"
          className="button button--primary photo-dialog__pick"
          onClick={() => pick(cameraRef.current)}
        >
          <Camera className="icon" aria-hidden="true" />
          {t('sketch.photo.camera')}
        </button>
      )}
      <button
        type="button"
        className={`button photo-dialog__pick${canTakePhoto ? '' : ' button--primary'}`}
        onClick={() => pick(fileRef.current)}
      >
        <ImageUp className="icon" aria-hidden="true" />
        {t('sketch.photo.choose')}
      </button>
    </div>
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={introId}
      className="dialog photo-dialog"
      onCancel={(event) => {
        // A file chooser closed without a file says "cancel" too, and it bubbles up from its
        // input; only the dialog's own (Escape) closes the dialog.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {t('sketch.photo.dialogTitle')}
      </h2>
      <p id={introId}>{t('sketch.photo.privacy')}</p>

      {/* The buttons open these; hidden, so Tab and screen readers meet only the buttons. */}
      <input
        ref={cameraRef}
        type="file"
        accept={cameraAccept}
        capture="environment"
        aria-label={t('sketch.photo.cameraInput')}
        hidden
        onChange={chosen}
      />
      <input
        ref={fileRef}
        type="file"
        accept={fileAccept}
        aria-label={t('sketch.photo.fileInput')}
        hidden
        onChange={chosen}
      />

      {stage.kind === 'choose' && (
        <>
          <p className="photo-dialog__tips-title">{t('sketch.photo.tips')}</p>
          <ul className="photo-dialog__tips">
            {tips.map((tip) => (
              <li key={tip}>{t(`sketch.photo.${tip}`)}</li>
            ))}
          </ul>
          {pickers}
        </>
      )}

      {preview && (
        <div className="photo-dialog__pictures">
          <img src={preview} alt={t('sketch.photo.photoAlt')} className="photo-dialog__photo" />
          {stage.kind === 'result' && (
            <svg
              className="photo-dialog__strokes"
              viewBox={`0 0 ${stage.reading.sketch.width} ${stage.reading.sketch.height}`}
              aria-hidden="true"
              focusable="false"
            >
              {stage.reading.sketch.strokes.map((stroke) => (
                <polyline
                  key={stroke.id}
                  points={stroke.points.map(([x, y]) => `${x},${y}`).join(' ')}
                />
              ))}
            </svg>
          )}
        </div>
      )}

      {stage.kind === 'reading' && (
        <p className="photo-dialog__status" role="status">
          {t('sketch.photo.reading')}
        </p>
      )}

      {stage.kind === 'result' && (
        <>
          <h3 ref={outcomeRef} tabIndex={-1} className="photo-dialog__outcome">
            {t('sketch.photo.resultTitle')}
          </h3>
          <p>{found(stage.reading)}</p>
          {stage.reading.marks > 0 && (
            <p className="photo-dialog__summary">
              {describeSketch(t, sketchSummary(stage.reading.sketch))}
            </p>
          )}
          {stage.reading.marks > 0 && sheetHasDrawing && (
            <fieldset className="photo-dialog__mode">
              <legend>{t('sketch.photo.mode')}</legend>
              {modes.map((option) => (
                <label key={option} className="photo-dialog__choice">
                  <input
                    type="radio"
                    name={modeName}
                    value={option}
                    checked={mode === option}
                    onChange={() => setMode(option)}
                  />
                  {t(`sketch.photo.${option}`)}
                </label>
              ))}
            </fieldset>
          )}
          <div className="dialog__actions">
            <button type="button" className="button" onClick={() => setStage({ kind: 'choose' })}>
              {t('sketch.photo.another')}
            </button>
            {stage.reading.marks > 0 && (
              <button type="button" className="button button--primary" onClick={place}>
                {t('sketch.photo.place')}
              </button>
            )}
          </div>
        </>
      )}

      {stage.kind === 'error' && (
        <>
          <h3 ref={outcomeRef} tabIndex={-1} className="photo-dialog__outcome">
            {t('sketch.photo.problemTitle')}
          </h3>
          <p className="photo-dialog__problem">{t(`sketch.photo.errors.${stage.code}`)}</p>
          <div className="dialog__actions">
            {stage.file && passing.includes(stage.code) && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  if (stage.file) void read(stage.file);
                }}
              >
                {t('sketch.photo.retry')}
              </button>
            )}
            <button
              type="button"
              className="button button--primary"
              onClick={() => setStage({ kind: 'choose' })}
            >
              {t('sketch.photo.another')}
            </button>
          </div>
        </>
      )}

      <div className="dialog__actions photo-dialog__close">
        <button type="button" className="button button--ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>
    </dialog>
  );
}

interface PhotoImportProps {
  projectId: string;
  sheet: Sketch;
  onPlace(next: Sketch): void;
}

/**
 * "Рисувате на хартия?" (A22): a photo of a sketch on paper becomes strokes on the sheet, where
 * people can correct them before the page is made – the same pipeline as drawings on the screen.
 */
export function PhotoImport({ projectId, sheet, onPlace }: PhotoImportProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const headingId = useId();
  return (
    <section className="photo-import" aria-labelledby={headingId}>
      <h2 id={headingId} className="photo-import__title">
        <DrawnIcon name="sketch-photo" icon={Camera} size="large" />
        {t('sketch.photo.title')}
      </h2>
      <p className="photo-import__intro">{t('sketch.photo.intro')}</p>
      <button type="button" className="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {t('sketch.photo.open')}
      </button>
      {open && (
        <PhotoDialog
          projectId={projectId}
          sheet={sheet}
          onPlace={onPlace}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
