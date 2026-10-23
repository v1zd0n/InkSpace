import { announce } from '@ssb/a11y';
import { type PointerEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { art, picture } from './art';
import { useLandingMotion } from './motion';

/** How far, in px, the rag must travel over the puddle to wipe it all away. */
export const wipeDistance = 900;

/** How much coffee is left after the rag moved `distance` px over it: from 1 down to 0. */
export function wipe(left: number, distance: number): number {
  const rest = left - distance / wipeDistance;
  return rest < 0.04 ? 0 : rest;
}

/** Whether two boxes on the screen overlap. */
export function overlaps(a: DOMRectReadOnly, b: DOMRectReadOnly): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** A gingham kitchen rag, drawn – until its picture (rag.webp) is added. */
function DrawnRag() {
  return (
    <svg className="rag__drawn" viewBox="0 0 140 104" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="rag-check" width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill="#f4f8fc" />
          <rect width="7" height="14" fill="#7fa7d9" opacity="0.45" />
          <rect width="14" height="7" fill="#7fa7d9" opacity="0.45" />
        </pattern>
      </defs>
      <path
        d="M10 18 C30 8 70 14 96 8 C112 4 128 10 132 24 C138 46 130 70 134 88 C120 98 86 92 60 98 C40 102 18 96 8 88 C12 66 4 40 10 18 Z"
        fill="url(#rag-check)"
        stroke="#5d7fae"
        strokeWidth="2"
      />
      <path
        d="M22 30 C50 40 86 30 118 38"
        fill="none"
        stroke="#5d7fae"
        strokeWidth="1.5"
        opacity="0.5"
      />
      <path
        d="M18 70 C48 62 90 74 122 66"
        fill="none"
        stroke="#5d7fae"
        strokeWidth="1.5"
        opacity="0.5"
      />
    </svg>
  );
}

/**
 * A cup of coffee on the top right corner of the sketchbook. A moment after the page opens it
 * tips over and the coffee runs down over the page. Beside it lies a rag: drag it over the puddle
 * to wipe it away, or press it (keyboard too) and it wipes by itself; once clean, the same rag
 * spills the cup again. With less motion, or "Спри анимациите", the cup simply stands.
 */
export function CoffeeCorner() {
  const { t } = useTranslation();
  const { still } = useLandingMotion();
  const [left, setLeft] = useState(1);
  const [round, setRound] = useState(0);
  const [spilled, setSpilled] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const puddleRef = useRef<SVGPathElement>(null);
  const ragRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ x: number; y: number; moved: number; last: { x: number; y: number } }>(
    null,
  );
  const ragPicture = picture('rag');
  const dirty = spilled && left > 0;
  const clean = spilled && left === 0;

  const finishWipe = () => {
    setLeft(0);
    setWiping(false);
    announce(t('landing.coffee.wiped'));
  };

  const spillAgain = () => {
    setLeft(1);
    setSpilled(false);
    setRound(round + 1);
  };

  /** A press without dragging: wipe by itself, or spill again when there is nothing to wipe. */
  const press = () => {
    if (dirty) setWiping(true);
    else if (spilled) spillAgain();
  };

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      moved: 0,
      last: { x: event.clientX, y: event.clientY },
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const step = Math.hypot(event.clientX - drag.last.x, event.clientY - drag.last.y);
    drag.moved += step;
    drag.last = { x: event.clientX, y: event.clientY };
    setOffset({ x: event.clientX - drag.x, y: event.clientY - drag.y });
    const puddle = puddleRef.current;
    const rag = ragRef.current;
    if (
      dirty &&
      puddle &&
      rag &&
      overlaps(rag.getBoundingClientRect(), puddle.getBoundingClientRect())
    ) {
      const rest = wipe(left, step);
      if (rest === 0) finishWipe();
      else setLeft(rest);
    }
  };

  const onPointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setOffset(null);
    // A press that hardly moved is a click: the keyboard's way, for the mouse too.
    if (drag && drag.moved < 6) press();
  };

  const ragStyle = offset ? { translate: `${offset.x}px ${offset.y}px` } : undefined;

  return (
    <div
      className="coffee"
      data-state={dirty ? 'spilled' : clean ? 'clean' : 'full'}
      data-again={round > 0 || undefined}
    >
      <div className="coffee__cup" key={round} aria-hidden="true">
        <svg className="coffee__spill" viewBox="0 0 240 260" focusable="false">
          <g className="coffee__mess" style={{ opacity: left, scale: `${0.55 + 0.45 * left}` }}>
            <path
              ref={puddleRef}
              className="coffee__puddle"
              d="M150 64 C162 62 172 72 168 84 C164 98 152 104 150 116 C148 130 166 140 164 158 C162 178 142 186 128 192 C114 198 112 214 96 222 C78 232 50 236 34 226 C18 216 16 196 28 184 C38 174 52 176 56 164 C60 150 70 140 86 138 C102 136 110 124 116 112 C124 96 132 84 136 74 C140 66 144 64 150 64 Z"
              onAnimationEnd={(event) => {
                if (event.animationName === 'spill') setSpilled(true);
              }}
            />
            <path className="coffee__shine" d="M48 214 C56 204 70 198 84 200" />
            <path
              className="coffee__shine coffee__shine--small"
              d="M140 150 C146 158 148 168 144 176"
            />
            <circle className="coffee__drop" cx="180" cy="198" r="4.5" />
            <circle className="coffee__drop" cx="14" cy="200" r="3.5" />
            <circle className="coffee__drop" cx="66" cy="252" r="3" />
            <circle className="coffee__drop" cx="196" cy="128" r="3" />
          </g>
        </svg>
        <img className="coffee__mug" src={art.mug} alt="" width={174} height={167} />
      </div>
      {!still && (
        <button
          ref={ragRef}
          type="button"
          className={[
            'rag',
            offset ? 'rag--held' : '',
            wiping ? 'rag--wiping' : '',
            spilled && left < 1 ? 'rag--used' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={ragStyle}
          aria-label={t(clean ? 'landing.coffee.spill' : 'landing.coffee.wipe')}
          aria-disabled={!spilled || undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            dragRef.current = null;
            setOffset(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              press();
            }
          }}
          onAnimationEnd={(event) => {
            if (event.animationName === 'rag-wipe') finishWipe();
          }}
        >
          {ragPicture ? <img className="rag__picture" src={ragPicture} alt="" /> : <DrawnRag />}
          <span className="rag__stain" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
