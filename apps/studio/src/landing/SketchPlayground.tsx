import { announce } from '@ssb/a11y';
import { registry } from '@ssb/blocks';
import type { Block } from '@ssb/schema';
import {
  createRecognizer,
  crossPaths,
  emptySketch,
  hamburgerPaths,
  handDrawn,
  linePaths,
  rectanglePaths,
  type Sketch,
  sketchToPage,
  type Stroke,
  type StrokePoint,
  zigzagPaths,
} from '@ssb/sketch';
import {
  Eraser,
  Heading,
  Image,
  Menu,
  MousePointerClick,
  PenLine,
  Sparkles,
  Type,
  Undo2,
} from 'lucide-react';
import { type PointerEvent, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** The part of the sheet people draw on, in sketch units (a desktop page is 1280 wide). */
export const playgroundSize = { width: 1280, height: 900 } as const;

/** The symbols the buttons add, for people who do not draw (the legend's symbols). */
export const playgroundSymbols = ['heading', 'image', 'text', 'button', 'menu'] as const;
export type PlaygroundSymbol = (typeof playgroundSymbols)[number];

const box = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

/** The lowest point drawn so far, so a new symbol goes under everything. */
export function contentEnd(strokes: readonly Stroke[]): number {
  let bottom = 0;
  for (const stroke of strokes)
    for (const point of stroke.points) bottom = Math.max(bottom, point[1]);
  return bottom;
}

/** A pause between the marks of one symbol, longer than the recognizer's gap within a mark. */
export const markPause = 2_000;

/**
 * A symbol drawn as a hand would (a little shake), under what is on the sheet, from `time`: a line
 * for a heading, a box and then an X in it for a picture, zigzags for text, a small box for a
 * button, three lines for a menu. Each mark is drawn a moment after the one before, as people do,
 * so the meaning rules see a box with an X inside rather than one odd shape. Null when the sheet
 * is full.
 */
export function drawSymbol(
  kind: PlaygroundSymbol,
  strokes: readonly Stroke[],
  time: number,
): Stroke[] | null {
  const top = strokes.length ? contentEnd(strokes) + 50 : 50;
  const height = { heading: 30, image: 260, text: 90, button: 64, menu: 40 }[kind];
  if (top + height > playgroundSize.height - 20) return null;
  const marks =
    kind === 'heading'
      ? [linePaths({ x: 60, y: top + 15 }, { x: 560, y: top + 15 })]
      : kind === 'image'
        ? [
            rectanglePaths(box(60, top, 520, height)),
            crossPaths(box(80, top + 20, 480, height - 40)),
          ]
        : kind === 'text'
          ? [zigzagPaths(box(60, top + 30, 640, 30))]
          : kind === 'button'
            ? [rectanglePaths(box(60, top, 220, height))]
            : [hamburgerPaths(box(1140, top, 70, height))];
  let start = time;
  return marks.flatMap((paths, mark) => {
    const drawn = handDrawn(paths, { noise: 2, seed: (Math.round(start) % 9973) + mark, start });
    // The next mark starts a moment after this one ends.
    start = (drawn.at(-1)?.points.at(-1)?.[2] ?? start) + markPause;
    return drawn.map((stroke, part) => ({
      ...stroke,
      id: `pg-${Math.round(time)}-${mark}-${part}`,
    }));
  });
}

/** When a new symbol is drawn: now, and at least a minute after the last line (a glyph of its own). */
export function nextSymbolTime(strokes: readonly Stroke[], now = Date.now()): number {
  const last = strokes.at(-1)?.points.at(-1)?.[2];
  return last === undefined ? now : Math.max(now, last + 60_000);
}

/** The buttons that add symbols, for people who do not draw. */
const symbolTools = [
  { kind: 'heading', icon: Heading },
  { kind: 'image', icon: Image },
  { kind: 'text', icon: Type },
  { kind: 'button', icon: MousePointerClick },
  { kind: 'menu', icon: Menu },
] as const satisfies readonly { kind: PlaygroundSymbol; icon: unknown }[];

const noStrokes: Stroke[] = [];

/** The sheet as it first appears: a heading, a picture, text and a button, drawn by hand. */
export function sampleStrokes(): Stroke[] {
  let strokes: Stroke[] = [];
  for (const kind of ['heading', 'image', 'text', 'button'] as const) {
    strokes = [
      ...strokes,
      ...(drawSymbol(kind, strokes, nextSymbolTime(strokes, 1_000_000)) ?? []),
    ];
  }
  return strokes;
}

/** The blocks of a page, in reading order, without the containers people do not draw. */
export function drawnBlocks(blocks: readonly Block[]): Block[] {
  return blocks.flatMap((block) =>
    ['section', 'columns', 'column'].includes(block.type) ? drawnBlocks(block.children) : [block],
  );
}

/** What the studio's pipeline makes of the strokes: the drawn blocks, in reading order. */
export function recognizePlayground(
  strokes: readonly Stroke[],
  recognizer: ReturnType<typeof createRecognizer>,
): Block[] {
  if (!strokes.length) return [];
  const sketch: Sketch = { ...emptySketch(), strokes: [...strokes] };
  return drawnBlocks(sketchToPage(sketch, { registry, recognizer }).blocks);
}

/** How a block looks in the little site: a grey bar for text, a warm picture, a button. */
function PreviewBlock({ block }: { block: Block }) {
  switch (block.type) {
    case 'heading':
      return <span className="playground-site__heading" />;
    case 'image':
    case 'video':
      return <span className="playground-site__image" />;
    case 'text':
      return (
        <span className="playground-site__text">
          <span />
          <span />
          <span />
        </span>
      );
    case 'button':
      return <span className="playground-site__button" />;
    case 'navigation':
      return (
        <span className="playground-site__menu">
          <span />
          <span />
          <span />
        </span>
      );
    default:
      return <span className="playground-site__box" />;
  }
}

/** Draws a stroke as a smooth line in the sheet's own units. */
const pathOf = (points: readonly StrokePoint[]) =>
  points.map(([x, y], index) => `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');

/**
 * "Опитайте сами": a small sheet to draw on with a mouse, a finger or a pen – or, without
 * drawing, buttons that add the symbols – and the page the studio's own recogniser (A12–A14)
 * makes of it, as a little site and in words. Nothing is faked: the same code as the sketch page.
 */
export function SketchPlayground() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'bg';
  const recognizer = useMemo(() => createRecognizer(), []);
  // Every state of the sheet so far, the last one shown: undo goes back a whole step.
  const [history, setHistory] = useState<Stroke[][]>(() => [sampleStrokes()]);
  const strokes = history.at(-1) ?? noStrokes;
  const [drawing, setDrawing] = useState<Stroke | null>(null);
  const [full, setFull] = useState(false);
  const titleId = useId();
  const helpId = useId();

  const blocks = useMemo(() => recognizePlayground(strokes, recognizer), [strokes, recognizer]);

  /** What was found, in words: "Програмата разпозна 3 блока: Заглавие, Снимка, Бутон." */
  const summaryOf = (found: readonly Block[]) =>
    found.length
      ? t('landing.playground.found', {
          count: found.length,
          blocks: found
            .map((block) => registry.get(block.type)?.labels[language].name ?? block.type)
            .join(', '),
        })
      : t('landing.playground.nothing');

  const show = (next: Stroke[]) => {
    setFull(false);
    announce(summaryOf(recognizePlayground(next, recognizer)));
  };

  const change = (next: Stroke[]) => {
    setHistory([...history, next]);
    show(next);
  };

  /** Pointer position in sketch units. */
  const pointOf = (event: PointerEvent<SVGSVGElement>): StrokePoint => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [
      ((event.clientX - rect.left) / rect.width) * playgroundSize.width,
      ((event.clientY - rect.top) / rect.height) * playgroundSize.height,
      Date.now(),
      event.pressure || 0.5,
    ];
  };

  const add = (kind: PlaygroundSymbol) => {
    const symbol = drawSymbol(kind, strokes, nextSymbolTime(strokes));
    if (!symbol) {
      setFull(true);
      announce(t('landing.playground.full'));
      return;
    }
    change([...strokes, ...symbol]);
  };

  return (
    <div className="playground">
      <div className="playground__sheet-wrap">
        <p id={titleId} className="playground__label">
          {t('landing.playground.sheet')}
        </p>
        <svg
          className="playground__sheet"
          viewBox={`0 0 ${playgroundSize.width} ${playgroundSize.height}`}
          role="img"
          aria-labelledby={titleId}
          aria-describedby={helpId}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDrawing({
              id: `pg-${Date.now()}`,
              pointer:
                event.pointerType === 'pen' || event.pointerType === 'touch'
                  ? event.pointerType
                  : 'mouse',
              points: [pointOf(event)],
            });
          }}
          onPointerMove={(event) => {
            if (!drawing) return;
            setDrawing({ ...drawing, points: [...drawing.points, pointOf(event)] });
          }}
          onPointerUp={() => {
            if (drawing && drawing.points.length > 1) change([...strokes, drawing]);
            setDrawing(null);
          }}
          onPointerCancel={() => setDrawing(null)}
        >
          {strokes.map((stroke) => (
            <path key={stroke.id} d={pathOf(stroke.points)} className="playground__ink" />
          ))}
          {drawing && (
            <path d={pathOf(drawing.points)} className="playground__ink playground__ink--live" />
          )}
        </svg>
        <p id={helpId} className="playground__help">
          {t('landing.playground.help')}
        </p>
        <div className="playground__tools" role="group" aria-label={t('landing.playground.tools')}>
          {symbolTools.map(({ kind, icon: Icon }) => (
            <button
              key={kind}
              type="button"
              className="button button--small"
              onClick={() => add(kind)}
            >
              <Icon className="icon" aria-hidden="true" />
              {t(`landing.playground.add.${kind}`)}
            </button>
          ))}
          <button
            type="button"
            className="button button--small button--ghost"
            disabled={history.length < 2}
            onClick={() => {
              const before = history.slice(0, -1);
              setHistory(before);
              show(before.at(-1) ?? []);
            }}
          >
            <Undo2 className="icon" aria-hidden="true" />
            {t('landing.playground.undo')}
          </button>
          <button
            type="button"
            className="button button--small button--ghost"
            disabled={!strokes.length}
            onClick={() => change([])}
          >
            <Eraser className="icon" aria-hidden="true" />
            {t('landing.playground.clear')}
          </button>
          <button
            type="button"
            className="button button--small button--ghost"
            onClick={() => change(sampleStrokes())}
          >
            <PenLine className="icon" aria-hidden="true" />
            {t('landing.playground.sample')}
          </button>
        </div>
        {full && (
          <p className="playground__note" role="status">
            {t('landing.playground.full')}
          </p>
        )}
      </div>

      <div className="playground__result">
        <p className="playground__label">
          <Sparkles className="icon" aria-hidden="true" />
          {t('landing.playground.result')}
        </p>
        <div className="playground-site" aria-hidden="true">
          <span className="playground-site__bar">
            <span />
            <span />
            <span />
          </span>
          <div className="playground-site__page">
            {blocks.map((block, index) => (
              <div
                key={block.id}
                className="playground-site__block"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                <PreviewBlock block={block} />
              </div>
            ))}
          </div>
        </div>
        <p className="playground__summary">{summaryOf(blocks)}</p>
      </div>
    </div>
  );
}
