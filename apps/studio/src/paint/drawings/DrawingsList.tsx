import { announce } from '@ssb/a11y';
import {
  type Drawing,
  drawingBounds,
  type DrawingStyleKind,
  moveDrawing,
  regionOf,
  restyleDrawing,
  rotateDrawing,
  scaleDrawing,
} from '@ssb/paint';
import type { TFunction } from 'i18next';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Layers,
  Minus,
  Plus,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { type KeyboardEvent, useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { PaintEngine } from '../PaintEngine';
import { ArtworkEditButton } from '../../workspace/ArtworkEditButton';
import { TransparencyButton } from '../../workspace/TransparencyEditor';

/** How far the arrows move a drawing: a step, and with Shift a bigger one. */
export const drawingStep = 10;
export const bigDrawingStep = 50;

/** Where a drawing is on the painting and how much of its width it takes, in words. */
export function drawingWhere(
  t: TFunction,
  drawing: Drawing,
  size: { width: number; height: number },
): string {
  const box = drawingBounds(drawing);
  const { row, column } = regionOf({ x: box.x + box.width / 2, y: box.y + box.height / 2 }, size);
  return t('paint.drawings.where', {
    row: t(`paint.drawings.rows.${row}`),
    column: t(`paint.drawings.columns.${column}`),
    share: Math.round((box.width / size.width) * 100),
  });
}

type Change = 'left' | 'right' | 'up' | 'down' | 'bigger' | 'smaller' | 'rotate';

/** A change of a drawing from a button, a key, the voice or the assistant, and what it says. */
export function changeDrawing(
  engine: PaintEngine,
  t: TFunction,
  id: string,
  change: Change,
  big = false,
): boolean {
  const step = big ? bigDrawingStep : drawingStep;
  const next = engine.changeDrawing(id, (drawing) => {
    switch (change) {
      case 'left':
        return moveDrawing(drawing, -step, 0);
      case 'right':
        return moveDrawing(drawing, step, 0);
      case 'up':
        return moveDrawing(drawing, 0, -step);
      case 'down':
        return moveDrawing(drawing, 0, step);
      case 'bigger':
        return scaleDrawing(drawing, big ? 1.5 : 1.15);
      case 'smaller':
        return scaleDrawing(drawing, big ? 1 / 1.5 : 1 / 1.15);
      case 'rotate':
        return rotateDrawing(drawing, big ? 90 : 15);
    }
  });
  if (!next) return false;
  const size = { width: engine.width, height: engine.height };
  const name = next.name;
  if (change === 'bigger' || change === 'smaller') {
    const share = Math.round((drawingBounds(next).width / size.width) * 100);
    announce(t('paint.drawings.sized', { name, share }));
  } else if (change === 'rotate') {
    announce(t('paint.drawings.rotated', { name, degrees: Math.round(next.rotation) }));
  } else {
    announce(t('paint.drawings.moved', { name, where: drawingWhere(t, next, size) }));
  }
  return true;
}

const keyChanges: Record<string, Change> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  '+': 'bigger',
  '=': 'bigger',
  '-': 'smaller',
  r: 'rotate',
  R: 'rotate',
};

const moveButtons = [
  ['left', ArrowLeft],
  ['up', ArrowUp],
  ['down', ArrowDown],
  ['right', ArrowRight],
] as const;

const styleChoices: readonly Exclude<DrawingStyleKind, 'custom'>[] = [
  'sketch',
  'outline',
  'illustration',
];

/**
 * The drawings over the painting (what the assistant drew): a list to pick one, and the buttons
 * and keys that move, size, turn, restyle, remove it or put it into the painting.
 */
export function DrawingsList({
  engine,
  drawings,
  selectedId,
}: {
  engine: PaintEngine;
  drawings: readonly Drawing[];
  selectedId: string | null;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const keysId = useId();
  const size = { width: engine.width, height: engine.height };
  const selected = drawings.find((drawing) => drawing.id === selectedId) ?? null;

  const remove = (drawing: Drawing) => {
    if (engine.removeDrawing(drawing.id)) {
      announce(t('paint.drawings.removed', { name: drawing.name }));
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, drawing: Drawing) => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      remove(drawing);
      return;
    }
    const change = keyChanges[event.key];
    if (!change || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    engine.selectDrawing(drawing.id);
    changeDrawing(engine, t, drawing.id, change, event.shiftKey);
  };

  return (
    <section className="paint-drawings" aria-labelledby={headingId}>
      <h3 id={headingId} className="paint-drawings__title">
        <Layers className="icon" aria-hidden="true" />
        {t('paint.drawings.title')}
      </h3>
      {drawings.length === 0 ? (
        <p className="paint-side__help">{t('paint.drawings.empty')}</p>
      ) : (
        <>
          <p id={keysId} className="paint-side__help">
            {t('paint.drawings.keys')}
          </p>
          <ul className="paint-drawings__list">
            {[...drawings].reverse().map((drawing) => (
              <li key={drawing.id}>
                <button
                  type="button"
                  className="paint-drawings__item"
                  aria-pressed={drawing.id === selectedId}
                  aria-describedby={keysId}
                  onClick={() => {
                    engine.selectDrawing(drawing.id);
                    announce(
                      t('paint.drawings.selected', {
                        name: drawing.name,
                        where: drawingWhere(t, drawing, size),
                      }),
                    );
                  }}
                  onKeyDown={(event) => onKeyDown(event, drawing)}
                >
                  {t('paint.drawings.item', {
                    name: drawing.name,
                    where: drawingWhere(t, drawing, size),
                  })}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {selected && (
        <div
          role="group"
          className="paint-drawings__tools"
          aria-label={t('paint.drawings.change', { name: selected.name })}
        >
          <div className="paint-drawings__row">
            <ArtworkEditButton drawing={selected} />
            <TransparencyButton drawing={selected} />
            {moveButtons.map(([change, Icon]) => (
              <button
                key={change}
                type="button"
                className="button button--small button--ghost"
                aria-label={t(`paint.drawings.${change}`)}
                title={t(`paint.drawings.${change}`)}
                onClick={() => changeDrawing(engine, t, selected.id, change)}
              >
                <Icon className="icon" aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="paint-drawings__row">
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={() => changeDrawing(engine, t, selected.id, 'bigger')}
            >
              <Plus className="icon" aria-hidden="true" />
              {t('paint.drawings.bigger')}
            </button>
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={() => changeDrawing(engine, t, selected.id, 'smaller')}
            >
              <Minus className="icon" aria-hidden="true" />
              {t('paint.drawings.smaller')}
            </button>
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={() => changeDrawing(engine, t, selected.id, 'rotate')}
            >
              <RotateCw className="icon" aria-hidden="true" />
              {t('paint.drawings.rotate')}
            </button>
          </div>
          {!selected.image && (
            <fieldset className="paint-drawings__styles">
              <legend>{t('paint.drawings.style')}</legend>
              {styleChoices.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  className="chip"
                  aria-pressed={selected.style.kind === kind}
                  onClick={() => {
                    engine.changeDrawing(selected.id, (drawing) =>
                      restyleDrawing(drawing, { kind }),
                    );
                    announce(
                      t('paint.drawings.restyled', {
                        name: selected.name,
                        style: t(`paint.drawings.styles.${kind}`),
                      }),
                    );
                  }}
                >
                  {t(`paint.drawings.styles.${kind}`)}
                </button>
              ))}
            </fieldset>
          )}
          <div className="paint-drawings__row">
            <button
              type="button"
              className="button button--small"
              onClick={() => {
                if (engine.flattenDrawing(selected.id)) {
                  announce(t('paint.drawings.flattened', { name: selected.name }));
                }
              }}
            >
              {t('paint.drawings.flatten')}
            </button>
            <button
              type="button"
              className="button button--small button--ghost"
              onClick={() => remove(selected)}
            >
              <Trash2 className="icon" aria-hidden="true" />
              {t('paint.drawings.remove')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
