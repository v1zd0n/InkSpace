import { announce } from '@ssb/a11y';
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';

import { art, picture } from './art';
import {
  cleanEnough,
  coffeeLeft,
  leftAfterPass,
  type Point,
  ragReach,
  toCoffee,
  turnedBack,
} from './coffeeWipe';
import { useLandingMotion } from './motion';

/** The rag's passes with one more place it went through: a new pass when it turned back. */
export function withPlace(passes: readonly (readonly Point[])[], place: Point): Point[][] {
  const all = passes.map((pass) => [...pass]);
  const pass = all.at(-1);
  if (!pass) return [[place]];
  const last = pass.at(-1);
  // It hardly moved: nothing new to wipe.
  if (last && Math.hypot(place.x - last.x, place.y - last.y) < 4) return all;
  const before = pass.at(-2);
  if (last && before && turnedBack(before, last, place)) return [...all, [last, place]];
  pass.push(place);
  return all;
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

/** The points of one pass, for a polyline (a single place is drawn as a dot). */
const polylinePoints = (pass: readonly Point[]) =>
  (pass.length === 1 ? [pass[0]!, pass[0]!] : pass)
    .map((place) => `${place.x.toFixed(1)},${place.y.toFixed(1)}`)
    .join(' ');

/**
 * A cup of coffee high in the corner of the desk. Once the paint has been poured it tips over and
 * the coffee runs down towards the name. Beside it lies a rag: drag it over the puddle and it
 * takes the coffee away where it passes – a stroke at a time, leaving lighter streaks – or press
 * it (keyboard too) and it wipes by itself; once clean, the same rag spills the cup again. With
 * less motion, or "Спри анимациите", the cup simply stands.
 */
export function CoffeeCorner() {
  const { t } = useTranslation();
  const { still } = useLandingMotion();
  const [passes, setPasses] = useState<Point[][]>([]);
  const [clean, setClean] = useState(false);
  const [round, setRound] = useState(0);
  const [spilled, setSpilled] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);
  const spillRef = useRef<SVGSVGElement>(null);
  const ragRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<{ x: number; y: number; moved: number; last: { x: number; y: number } }>(
    null,
  );
  // What the handlers read: the passes so far, even before the page shows them.
  const passesRef = useRef<Point[][]>([]);
  const ids = useId();
  const ragPicture = picture('rag');
  const left = useMemo(() => coffeeLeft(passes), [passes]);
  const dirty = spilled && !clean;

  const changePasses = (next: Point[][]) => {
    passesRef.current = next;
    setPasses(next);
  };

  const finishWipe = () => {
    setClean(true);
    setWiping(false);
    announce(t('landing.coffee.wiped'));
  };

  const spillAgain = () => {
    changePasses([]);
    setClean(false);
    setSpilled(false);
    setRound(round + 1);
  };

  /**
   * The rag takes away the coffee under its middle, wherever it is now. Moved by hand, it is done
   * once little is left; wiping by itself, it goes all the way first.
   */
  const wipeHere = (byItself = false) => {
    const rag = ragRef.current;
    const spill = spillRef.current;
    if (!dirty || !rag || !spill) return;
    const box = rag.getBoundingClientRect();
    const place = toCoffee(
      { x: box.left + box.width / 2, y: box.top + box.height / 2 },
      spill.getBoundingClientRect(),
    );
    if (!place) return;
    const next = withPlace(passesRef.current, place);
    changePasses(next);
    if (!byItself && coffeeLeft(next) < cleanEnough) finishWipe();
  };
  const onFrame = useEffectEvent(() => wipeHere(true));

  // Wiping by itself: the rag goes over the puddle (rag-wipe), wiping wherever it is.
  useEffect(() => {
    if (!wiping) return;
    let frame = 0;
    const step = () => {
      onFrame();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [wiping]);

  /** A press without dragging: wipe by itself, or spill again when there is nothing to wipe. */
  const press = () => {
    if (dirty) {
      changePasses([...passesRef.current, []]);
      setWiping(true);
    } else if (spilled) spillAgain();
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
    // Every time it is put down, a new pass begins.
    if (dirty) changePasses([...passesRef.current, []]);
  };

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    drag.moved += Math.hypot(event.clientX - drag.last.x, event.clientY - drag.last.y);
    drag.last = { x: event.clientX, y: event.clientY };
    setOffset({ x: event.clientX - drag.x, y: event.clientY - drag.y });
    wipeHere();
  };

  const onPointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    setOffset(null);
    // A press that hardly moved is a click: the keyboard's way, for the mouse too.
    if (drag && drag.moved < 6) press();
  };

  // How much coffee the rag has soaked up.
  const soak = clean ? 1 : spilled ? 1 - left : 0;
  const ragStyle = {
    '--soak': soak.toFixed(2),
    ...(offset ? { translate: `${offset.x}px ${offset.y}px` } : {}),
  } as CSSProperties;

  return (
    <div
      className="coffee"
      data-state={dirty ? 'spilled' : clean ? 'clean' : 'full'}
      data-again={round > 0 || undefined}
    >
      <div className="coffee__cup" key={round} aria-hidden="true">
        <svg ref={spillRef} className="coffee__spill" viewBox="0 0 240 260" focusable="false">
          <defs>
            {/* The edges of what the rag took away are streaky, as a cloth leaves them. */}
            <filter id={`${ids}-streaks`} x="-20%" y="-20%" width="140%" height="140%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9 0.07" numOctaves="2" seed="4" />
              <feDisplacementMap
                in="SourceGraphic"
                scale="14"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
            <mask
              id={`${ids}-wiped`}
              maskUnits="userSpaceOnUse"
              x="-40"
              y="-40"
              width="320"
              height="340"
            >
              <rect x="-40" y="-40" width="320" height="340" fill="white" />
              <g filter={`url(#${ids}-streaks)`}>
                {passes.map(
                  (pass, index) =>
                    pass.length > 0 && (
                      <polyline
                        // The passes only ever grow at the end: a pass keeps its place.
                        key={index}
                        points={polylinePoints(pass)}
                        fill="none"
                        stroke="black"
                        strokeOpacity={1 - leftAfterPass}
                        strokeWidth={ragReach * 2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ),
                )}
              </g>
            </mask>
          </defs>
          <g className="coffee__mess" mask={`url(#${ids}-wiped)`}>
            <path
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
          className={['rag', offset ? 'rag--held' : '', wiping ? 'rag--wiping' : '']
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
            if (event.animationName === 'rag-wipe' && wiping) finishWipe();
          }}
        >
          {ragPicture ? <img className="rag__picture" src={ragPicture} alt="" /> : <DrawnRag />}
          <span className="rag__stain" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
