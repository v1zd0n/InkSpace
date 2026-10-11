import {
  cleanStroke,
  cleanupDefaults,
  commit,
  createRecognizer,
  measureAccuracy,
  type PrimitiveKind,
  primitiveKinds,
  type RecordedSample,
  removeNoise,
  type Sketch,
  sketchSummary,
  startHistory,
} from '@ssb/sketch';
import { Download, Save, Trash2, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { downloadJson } from '../utils/download';
import { readSamples, writeSamples } from './recordedSamples';
import { SketchBoard } from './SketchBoard';

/** A small sheet for one symbol at a time. */
const emptyPad = (): Sketch => ({ width: 600, height: 400, strokes: [], shapes: [] });

/** The pad's strokes, cleaned like the pipeline does, as plain point lists. */
export function padStrokes(sketch: Sketch): { x: number; y: number }[][] {
  return removeNoise(
    sketch.strokes.map((stroke) => cleanStroke(stroke)),
    cleanupDefaults.minLength,
  ).map((stroke) => stroke.points.map(([x, y]) => ({ x, y })));
}

/**
 * Development tool for A12: draw a symbol, see what the recognizer makes of it, and keep it as
 * a sample. The samples measure the baseline accuracy of the program's own templates on real
 * drawings and become extra templates in this browser; "Изтегли" saves them as JSON for the
 * test set. Only in `pnpm dev`.
 */
export function TemplateRecorderPage() {
  const { t } = useTranslation();
  useDocumentTitle(t('templates.title'));
  const [history, setHistory] = useState(() => startHistory(emptyPad()));
  const [kind, setKind] = useState<PrimitiveKind>('rectangle');
  const [samples, setSamples] = useState<RecordedSample[]>(() => readSamples());
  const recognizer = useMemo(() => createRecognizer(), []);
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;

  const pad = history.present;
  const strokes = useMemo(() => padStrokes(pad), [pad]);
  const result = useMemo(
    () => (strokes.length ? recognizer.recognizeStrokes(strokes) : null),
    [strokes, recognizer],
  );
  const accuracy = useMemo(() => measureAccuracy(samples, recognizer), [samples, recognizer]);
  const kindName = (value: PrimitiveKind) => t(`templates.kinds.${value}`);

  const save = (next: RecordedSample[]) => {
    setSamples(next);
    writeSamples(next);
  };

  return (
    <div className="template-recorder">
      <div className="page-header">
        <div className="page-header__text">
          <p className="eyebrow">{t('templates.devOnly')}</p>
          <PageHeading>{t('templates.title')}</PageHeading>
          <p className="page-header__lead">{t('templates.intro')}</p>
        </div>
      </div>

      <div className="template-recorder__grid">
        <section aria-labelledby={id('draw')} className="template-recorder__card">
          <h2 id={id('draw')}>{t('templates.drawTitle')}</h2>
          <div className="field">
            <label htmlFor={id('kind')} className="field__label">
              {t('templates.kind')}
            </label>
            <select
              id={id('kind')}
              className="field__input"
              value={kind}
              onChange={(event) => setKind(event.target.value as PrimitiveKind)}
            >
              {primitiveKinds.map((value) => (
                <option key={value} value={value}>
                  {kindName(value)}
                </option>
              ))}
            </select>
          </div>
          <SketchBoard
            sketch={pad}
            summary={sketchSummary(pad)}
            tool="pen"
            tremor={false}
            zoom={1}
            descriptionId={id('result')}
            keysHelpId={id('result')}
            onChange={(next, group) => setHistory((current) => commit(current, next, group))}
            onShapeKey={() => {}}
            shapeRef={() => {}}
          />
          <p id={id('result')} className="template-recorder__result" aria-live="polite">
            {result
              ? t('templates.result', {
                  name: kindName(result.kind),
                  percent: Math.round(result.confidence * 100),
                  alternatives: result.alternatives.map((item) => kindName(item.kind)).join(', '),
                })
              : t('templates.empty')}
          </p>
          <div className="template-recorder__actions">
            <button
              type="button"
              className="button button--primary"
              disabled={!strokes.length}
              onClick={() => {
                save([...samples, { kind, strokes }]);
                setHistory(startHistory(emptyPad()));
              }}
            >
              <Save className="icon" aria-hidden="true" />
              {t('templates.save', { name: kindName(kind) })}
            </button>
            <button
              type="button"
              className="button"
              disabled={!pad.strokes.length}
              onClick={() => setHistory(startHistory(emptyPad()))}
            >
              <Trash2 className="icon" aria-hidden="true" />
              {t('templates.clear')}
            </button>
          </div>
        </section>

        <section aria-labelledby={id('saved')} className="template-recorder__card">
          <h2 id={id('saved')}>{t('templates.savedTitle', { count: samples.length })}</h2>
          <p>
            {samples.length
              ? t('templates.accuracy', {
                  right: accuracy.right,
                  total: accuracy.total,
                  percent: Math.round((accuracy.right / accuracy.total) * 100),
                })
              : t('templates.noSamples')}
          </p>
          {Object.keys(accuracy.mistakes).length > 0 && (
            <p className="template-recorder__mistakes">
              {t('templates.mistakes', {
                list: Object.entries(accuracy.mistakes)
                  .map(([pair, count]) => {
                    const [drawn, found] = pair.split(' → ') as [PrimitiveKind, PrimitiveKind];
                    return t('templates.mistake', {
                      drawn: kindName(drawn),
                      found: kindName(found),
                      count,
                    });
                  })
                  .join('; '),
              })}
            </p>
          )}
          <ul className="template-recorder__list">
            {samples.map((sample, index) => (
              // Samples have no id of their own; their place in the list is stable here.
              <li key={index}>
                <span>
                  {t('templates.sample', {
                    number: index + 1,
                    name: kindName(sample.kind),
                    strokes: sample.strokes.length,
                  })}
                </span>
                <button
                  type="button"
                  className="button button--small button--ghost"
                  aria-label={t('templates.remove', { number: index + 1 })}
                  onClick={() => save(samples.filter((_, other) => other !== index))}
                >
                  <X className="icon" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="button"
            disabled={!samples.length}
            onClick={() => downloadJson('ssb-sketch-samples.json', samples)}
          >
            <Download className="icon" aria-hidden="true" />
            {t('templates.download')}
          </button>
        </section>
      </div>
    </div>
  );
}
