import { findBlock } from '@ssb/schema';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { lessMotion } from '../../art/snail/motion';
import { Snail } from '../../art/snail/Snail';
import type { SnailMoveName } from '../../art/snail/snailMoves';
import { type ArtShowing, useSiteArt } from '../assistant/siteArt';
import { strokePoints } from '../assistant/siteParts';
import { useEditorStore } from '../editorStore';
import type { BlockBox } from './bridge';

/** Where a picture of a site sits over its block, in the preview's pixels. */
export interface ArtFrame {
  left: number;
  top: number;
  width: number;
  height: number;
  /** A scene fills its block (and is cut to it); a cut-out keeps its shape inside its frame. */
  fit: 'slice' | 'meet';
}

const stickerSides = { s: 112, m: 192, l: 288 } as const;

/**
 * The frame of the picture: a scene covers its block; a scene's character stands in its lower
 * corner, on the other side of the title; a sticker is a square at the top of its block, placed
 * as the sticker is.
 */
export function artFrame(
  showing: ArtShowing,
  box: BlockBox,
  props: Record<string, unknown>,
): ArtFrame {
  const { prop } = showing.slot;
  if (prop === 'backdrop' || prop === 'image')
    return { left: box.x, top: box.y, width: box.width, height: box.height, fit: 'slice' };
  if (prop === 'character') {
    const side = Math.min(Math.max(box.width * 0.24, 140), 336, box.height * 0.6);
    const left =
      props.composition === 'right' ? box.x + box.width * 0.04 : box.x + box.width * 0.96 - side;
    return { left, top: box.y + box.height - side, width: side, height: side, fit: 'meet' };
  }
  const side = Math.min(
    stickerSides[(props.size as keyof typeof stickerSides) ?? 'm'] ?? 192,
    box.width,
  );
  const align = props.align ?? 'center';
  const left =
    align === 'left'
      ? box.x
      : align === 'right'
        ? box.x + box.width - side
        : box.x + (box.width - side) / 2;
  return { left, top: box.y, width: side, height: side, fit: 'meet' };
}

/** How long each part of the drawing takes, in ms. */
export const timing = {
  crawl: 700,
  sketch: 4200,
  colour: 2400,
  fade: 600,
  farewell: 1300,
} as const;

const pathOf = (points: { x: number; y: number }[], width: number, height: number) =>
  points
    .map(
      (point, index) =>
        `${index ? 'L' : 'M'}${((point.x / 100) * width).toFixed(1)} ${((point.y / 100) * height).toFixed(1)}`,
    )
    .join(' ');

/**
 * The snail draws a picture of the site over its place in the preview, before it goes into the
 * block: it crawls there, sketches the picture's lines in pencil (its brush on the line), colours
 * the picture in with broad strokes, lets the pencil fade, hops for joy and goes into its shell.
 * The picture was checked before; the drawing only shows it being made. Decoration for the eyes:
 * what happens is said in words (siteArt.ts). With less motion nothing of it is shown.
 */
export function SiteSketchOverlay({ boxes }: { boxes: readonly BlockBox[] }) {
  const showing = useSiteArt((state) => state.showing);
  const page = useEditorStore((state) => state.page);
  const box = showing ? boxes.find((item) => item.id === showing.slot.blockId) : undefined;
  const props = showing && page ? (findBlock(page, showing.slot.blockId)?.block.props ?? {}) : {};

  // Nothing to draw over (the block is not in view, or less motion): it goes in at once.
  useEffect(() => {
    if (showing && (!box || lessMotion())) useSiteArt.getState().finished();
  }, [showing, box]);

  if (!showing || !box || lessMotion()) return null;
  return (
    <Drawing
      key={`${showing.slot.slot}-${showing.slot.blockId}`}
      showing={showing}
      frame={artFrame(showing, box, props)}
    />
  );
}

function Drawing({ showing, frame }: { showing: ArtShowing; frame: ArtFrame }) {
  const id = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [pen, setPen] = useState<{ x: number; y: number; left: boolean } | null>(null);
  const [moves, setMoves] = useState<readonly SnailMoveName[]>(['crawlSide']);
  const { width, height } = showing.art.image;
  const lines = useMemo(
    () =>
      showing.art.strokes
        .map((stroke) => pathOf(strokePoints(stroke.points), width, height))
        .filter((path) => path.includes('L')),
    [showing, width, height],
  );

  useEffect(() => {
    const svg = svgRef.current;
    const layer = layerRef.current;
    if (!svg || !layer) return;
    const sketch = [...svg.querySelectorAll<SVGPathElement>('[data-sketch]')];
    const brush = [...svg.querySelectorAll<SVGPathElement>('[data-brush]')];
    const fill = svg.querySelector<SVGRectElement>('[data-fill]');
    const group = svg.querySelector<SVGGElement>('[data-lines]');
    const length = (path: SVGPathElement) =>
      typeof path.getTotalLength === 'function' ? path.getTotalLength() : 0;
    const lengths = sketch.map(length);
    const total = lengths.reduce((sum, value) => sum + value, 0) || 1;
    const brushLengths = brush.map(length);
    const brushTotal = brushLengths.reduce((sum, value) => sum + value, 0) || 1;
    for (const [index, path] of sketch.entries()) {
      path.style.strokeDasharray = `${lengths[index]} ${lengths[index]}`;
      path.style.strokeDashoffset = `${lengths[index]}`;
    }
    for (const [index, path] of brush.entries()) {
      path.style.strokeDasharray = `${brushLengths[index]} ${brushLengths[index]}`;
      path.style.strokeDashoffset = `${brushLengths[index]}`;
    }
    /** The pen at `along` of a path, in the layer's pixels. */
    const place = (
      path: SVGPathElement,
      along: number,
      previous: { x: number; y: number } | null,
    ) => {
      if (typeof path.getPointAtLength !== 'function') return null;
      const point = path.getPointAtLength(along);
      const matrix = svg.getScreenCTM();
      const origin = layer.getBoundingClientRect();
      if (!matrix) return null;
      const screen = new DOMPoint(point.x, point.y).matrixTransform(matrix);
      const x = screen.x - origin.left;
      const y = screen.y - origin.top;
      return { x, y, left: previous ? x < previous.x - 0.5 : false };
    };
    /** Draws `share` (0–1) of a set of paths, in order, and says where the pen is. */
    const drawTo = (paths: SVGPathElement[], sizes: number[], sum: number, share: number) => {
      let left = share * sum;
      let tip: { path: SVGPathElement; along: number } | null = null;
      for (const [index, path] of paths.entries()) {
        const size = sizes[index]!;
        const drawn = Math.max(0, Math.min(size, left));
        path.style.strokeDashoffset = `${size - drawn}`;
        if (drawn > 0 && drawn < size) tip = { path, along: drawn };
        left -= size;
      }
      return tip;
    };

    let frame = 0;
    let start = -1;
    let last: { x: number; y: number; left: boolean } | null = null;
    const end = timing.crawl + timing.sketch + timing.colour + timing.fade + timing.farewell;
    const tick = (time: number) => {
      if (start < 0) start = time;
      const t = time - start;
      if (t < timing.crawl) {
        // From the corner where the snail lives to the start of the first line.
        const first = sketch[0] ? place(sketch[0], 0, null) : null;
        const share = t / timing.crawl;
        const fromX = layer.clientWidth;
        const fromY = layer.clientHeight;
        if (first)
          setPen({
            x: fromX + (first.x - fromX) * share,
            y: fromY + (first.y - fromY) * share,
            left: true,
          });
      } else if (t < timing.crawl + timing.sketch) {
        setMoves((current) => (current[0] === 'paintSide' ? current : ['paintSide']));
        const tip = drawTo(sketch, lengths, total, (t - timing.crawl) / timing.sketch);
        if (tip) {
          last = place(tip.path, tip.along, last) ?? last;
          if (last) setPen(last);
        }
      } else if (t < timing.crawl + timing.sketch + timing.colour) {
        drawTo(sketch, lengths, total, 1);
        const share = (t - timing.crawl - timing.sketch) / timing.colour;
        const tip = drawTo(brush, brushLengths, brushTotal, Math.min(1, share * 1.15));
        if (fill) fill.style.opacity = `${Math.max(0, (share - 0.7) / 0.3)}`;
        if (tip) {
          last = place(tip.path, tip.along, last) ?? last;
          if (last) setPen(last);
        }
      } else if (t < end - timing.farewell) {
        if (fill) fill.style.opacity = '1';
        if (group)
          group.style.opacity = `${1 - (t - timing.crawl - timing.sketch - timing.colour) / timing.fade}`;
      } else {
        if (group) group.style.opacity = '0';
        setMoves((current) => (current[0] === 'happy' ? current : ['happy', 'goHome']));
      }
      if (t < end) frame = requestAnimationFrame(tick);
      else useSiteArt.getState().finished();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [lines]);

  // Broad strokes of colour along the same lines, wide enough to cover the picture between them.
  const brushWidth = Math.max(width, height) * 0.09;
  return (
    <div
      ref={layerRef}
      className="site-sketch"
      aria-hidden="true"
      style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
    >
      <svg
        ref={svgRef}
        className="site-sketch__picture"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio={`xMidYMid ${frame.fit}`}
        width="100%"
        height="100%"
      >
        <defs>
          <mask
            id={`colour-${id}`}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={width}
            height={height}
          >
            {lines.map((path, index) => (
              <path
                key={index}
                data-brush
                d={path}
                fill="none"
                stroke="#fff"
                strokeWidth={brushWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
            <rect
              data-fill
              x="0"
              y="0"
              width={width}
              height={height}
              fill="#fff"
              style={{ opacity: 0 }}
            />
          </mask>
        </defs>
        <image
          href={showing.art.image.dataUrl}
          width={width}
          height={height}
          mask={`url(#colour-${id})`}
        />
        <g data-lines className="site-sketch__lines">
          {lines.map((path, index) => (
            <path key={index} data-sketch d={path} fill="none" vectorEffect="non-scaling-stroke" />
          ))}
        </g>
      </svg>
      {pen && (
        <span
          className="site-sketch__snail"
          style={{ left: pen.x, top: pen.y }}
          data-left={pen.left || undefined}
        >
          <Snail play={moves} flip={pen.left} />
        </span>
      )}
    </div>
  );
}
