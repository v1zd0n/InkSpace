import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import {
  blocksToOutline,
  createRecognizer,
  outlineToText,
  type PrimitiveKind,
  primitiveKinds,
  sketchToPage,
  testSetFileSchema,
  textToOutline,
} from '@ssb/sketch';
import { ArrowLeft, ArrowRight, Check, Download, Upload } from 'lucide-react';
import { type ChangeEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { downloadJson } from '../utils/download';
import { collectedSessions, type SessionFile } from './collection';
import { type Label, labelItems, labelledFile, type LabelItem } from './labelling';
import { SketchPreview } from './SketchPreview';

const blockTypes = new Set(registry.all().map((definition) => definition.type));

/** The choice for one shape drawing: one of the kinds, or "leave it out". */
function ShapeLabel({
  entry,
  label,
  onLabel,
}: {
  entry: Extract<LabelItem, { kind: 'shape' }>;
  label: Label | undefined;
  onLabel(label: Label): void;
}) {
  const { t } = useTranslation();
  const name = useId();
  const recognizer = useMemo(() => createRecognizer(), []);
  const guess = useMemo(() => recognizer.recognizeStrokes(entry.item.strokes), [recognizer, entry]);
  const chosen = !label
    ? entry.item.kind
    : label.remove
      ? 'remove'
      : 'shape' in label
        ? label.shape
        : entry.item.kind;
  const [value, setValue] = useState<string>(chosen);
  const kindName = (kind: PrimitiveKind) => t(`templates.kinds.${kind}`);

  return (
    <>
      <SketchPreview
        strokes={entry.item.strokes}
        label={t('lab.label.shapePicture', {
          name: kindName(entry.item.kind),
          author: entry.item.author ?? '–',
        })}
      />
      <p>
        {t('lab.label.guess', {
          name: kindName(guess.kind),
          percent: Math.round(guess.confidence * 100),
        })}
      </p>
      <fieldset className="lab-kinds">
        <legend className="field__label">{t('lab.label.whatIsDrawn')}</legend>
        {primitiveKinds.map((kind) => (
          <label key={kind} className="manage-check">
            <input
              type="radio"
              name={name}
              value={kind}
              checked={value === kind}
              onChange={() => setValue(kind)}
            />
            {kindName(kind)}
          </label>
        ))}
        <label className="manage-check">
          <input
            type="radio"
            name={name}
            value="remove"
            checked={value === 'remove'}
            onChange={() => setValue('remove')}
          />
          {t('lab.label.remove')}
        </label>
      </fieldset>
      <div className="lab-actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() =>
            onLabel(value === 'remove' ? { remove: true } : { shape: value as PrimitiveKind })
          }
        >
          <Check className="icon" aria-hidden="true" />
          {t('lab.label.confirm')}
        </button>
      </div>
    </>
  );
}

/** The expected blocks of one page drawing, as an outline people can type. */
function PageLabel({
  entry,
  label,
  onLabel,
}: {
  entry: Extract<LabelItem, { kind: 'page' }>;
  label: Label | undefined;
  onLabel(label: Label): void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const recognizer = useMemo(() => createRecognizer(), []);
  const initial = label && 'expected' in label ? label.expected : entry.item.expected;
  const [text, setText] = useState(() => outlineToText(initial));
  const [problem, setProblem] = useState<string | null>(null);

  const confirm = () => {
    const read = textToOutline(text, blockTypes);
    if ('problem' in read) {
      const found = read.problem;
      setProblem(
        found.code === 'empty'
          ? t('lab.label.outlineEmpty')
          : found.code === 'indent'
            ? t('lab.label.outlineIndent', { line: found.line })
            : t('lab.label.outlineUnknown', { line: found.line, type: found.type }),
      );
      document.getElementById(id)?.focus();
      return;
    }
    setProblem(null);
    onLabel({ expected: read.blocks });
  };

  return (
    <>
      <SketchPreview
        sketch={entry.item.sketch}
        label={t('lab.label.pagePicture', { author: entry.item.author ?? '–' })}
      />
      <div className="field">
        <label htmlFor={id} className="field__label">
          {t('lab.label.outline')}
        </label>
        <p id={`${id}-hint`} className="field__hint">
          {t('lab.label.outlineHint')}
        </p>
        <textarea
          id={id}
          rows={10}
          className="field__input lab-outline"
          value={text}
          spellCheck={false}
          aria-invalid={problem ? true : undefined}
          aria-describedby={[`${id}-hint`, problem && `${id}-error`].filter(Boolean).join(' ')}
          onChange={(event) => setText(event.target.value)}
        />
        {problem && (
          <p id={`${id}-error`} className="field__error">
            {problem}
          </p>
        )}
      </div>
      <div className="lab-actions">
        <button
          type="button"
          className="button"
          onClick={() => {
            const { blocks } = sketchToPage(entry.item.sketch, { registry, recognizer });
            setText(outlineToText(blocksToOutline(blocks)));
            announce(t('lab.label.filled'));
          }}
        >
          {t('lab.label.fromProgram')}
        </button>
        <button type="button" className="button button--primary" onClick={confirm}>
          <Check className="icon" aria-hidden="true" />
          {t('lab.label.confirm')}
        </button>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => onLabel({ remove: true })}
        >
          {t('lab.label.remove')}
        </button>
      </div>
    </>
  );
}

/**
 * Labelling the collected drawings (A21): every drawing of the sessions in this browser or of
 * loaded files, one at a time, with what the recognizer makes of it. Only checked drawings go
 * into the downloaded test set file.
 */
export function LabelPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('lab.label.title'));
  const ids = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [files, setFiles] = useState<SessionFile[]>([]);
  const [labels, setLabels] = useState<Record<string, Label>>({});
  const [index, setIndex] = useState(0);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    let current = true;
    void collectedSessions.list().then((stored) => {
      if (current) setFiles((loaded) => [...stored, ...loaded]);
    });
    return () => {
      current = false;
    };
  }, []);

  const items = useMemo(() => labelItems(files), [files]);
  const entry = items[index];
  const done = items.filter((item) => labels[item.item.id]).length;

  // Moving to another drawing puts focus on its heading.
  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
    moved.current = false;
  }, [index]);

  const go = (next: number) => {
    moved.current = true;
    setIndex(Math.max(0, Math.min(items.length - 1, next)));
  };

  const load = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(event.target.files ?? [])];
    event.target.value = '';
    const loaded: SessionFile[] = [];
    for (const file of chosen) {
      try {
        loaded.push(testSetFileSchema.parse(JSON.parse(await file.text())));
      } catch {
        setLoadProblem(t('lab.label.loadFailed', { name: file.name }));
        return;
      }
    }
    setLoadProblem(null);
    setFiles((current) => [...current, ...loaded]);
    announce(t('lab.label.loaded', { count: loaded.length }));
  };

  const label = (value: Label) => {
    if (!entry) return;
    setLabels((current) => ({ ...current, [entry.item.id]: value }));
    announce(value.remove ? t('lab.label.removed') : t('lab.label.confirmed'));
    if (index < items.length - 1) go(index + 1);
  };

  return (
    <div className="lab">
      <div className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">{t('lab.eyebrow')}</p>
          <PageHeading>{t('lab.label.title')}</PageHeading>
          <p className="page-header__lead">{t('lab.label.intro')}</p>
        </div>
      </div>

      <section aria-labelledby={`${ids}-files`} className="lab-card">
        <h2 id={`${ids}-files`}>{t('lab.label.filesTitle')}</h2>
        <p>{t('lab.label.status', { files: files.length, count: items.length, done })}</p>
        <div className="field">
          <label htmlFor={`${ids}-upload`} className="field__label">
            <Upload className="icon" aria-hidden="true" /> {t('lab.label.upload')}
          </label>
          <input
            id={`${ids}-upload`}
            type="file"
            accept="application/json,.json"
            multiple
            className="field__input"
            onChange={(event) => void load(event)}
          />
        </div>
        {loadProblem && (
          <p role="alert" className="field__error">
            {loadProblem}
          </p>
        )}
        <button
          type="button"
          className="button"
          disabled={done === 0}
          onClick={() =>
            downloadJson(
              `test-set-${new Date().toISOString().slice(0, 10)}.json`,
              labelledFile(items, labels),
            )
          }
        >
          <Download className="icon" aria-hidden="true" />
          {t('lab.label.download', { count: done })}
        </button>
      </section>

      {entry ? (
        <section aria-labelledby={`${ids}-item`} className="lab-card">
          <h2 id={`${ids}-item`} ref={headingRef} tabIndex={-1}>
            {t('lab.label.itemTitle', { number: index + 1, count: items.length })}
            {labels[entry.item.id] && (
              <span className="badge badge--success">
                {labels[entry.item.id]!.remove
                  ? t('lab.label.removedBadge')
                  : t('lab.label.doneBadge')}
              </span>
            )}
          </h2>
          {entry.kind === 'shape' ? (
            <ShapeLabel
              key={entry.item.id}
              entry={entry}
              label={labels[entry.item.id]}
              onLabel={label}
            />
          ) : (
            <PageLabel
              key={entry.item.id}
              entry={entry}
              label={labels[entry.item.id]}
              onLabel={label}
            />
          )}
          <nav aria-label={t('lab.label.navigation')} className="lab-actions">
            <button
              type="button"
              className="button"
              disabled={index === 0}
              onClick={() => go(index - 1)}
            >
              <ArrowLeft className="icon" aria-hidden="true" />
              {t('lab.label.previous')}
            </button>
            <button
              type="button"
              className="button"
              disabled={index >= items.length - 1}
              onClick={() => go(index + 1)}
            >
              {t('lab.label.next')}
              <ArrowRight className="icon" aria-hidden="true" />
            </button>
          </nav>
        </section>
      ) : (
        <p className="empty-state">{t('lab.label.empty')}</p>
      )}
    </div>
  );
}
