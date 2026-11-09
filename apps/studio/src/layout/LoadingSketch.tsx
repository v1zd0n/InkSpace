import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { readSystemPreferences, useDisplayStore } from '../display/displayStore';
import { loadingStrokes, pathOf, sketchTimeline } from './loadingTimeline';

/** The colour put on once the lines are there: the header, the picture and the button. */
const washes = [
  { x: 20, y: 18, width: 200, height: 26, colour: 'var(--at-coral)' },
  { x: 20, y: 56, width: 120, height: 76, colour: 'var(--at-gold)' },
  { x: 154, y: 112, width: 56, height: 20, colour: 'var(--at-tangerine)' },
];

/** How the lines of the drawing come one after another while the page loads. */
export const loadingLines = ['pencils', 'paper', 'paints', 'blocks'] as const;

/** The time of one drawing, from the first line to the paper clean again. */
const cycle = '5s';
const lineEvery = 1600;
/** The drawing takes this share of the loop; then the colours, a pause, and the sheet is clean. */
const timeline = sketchTimeline(loadingStrokes, 0.62);

/**
 * Shown while the studio loads: on a sheet taped to the desk a pencil sketches a little site – a
 * header, a picture, text and a button – the colours wash in, and it starts again; under it the
 * name and "Зареждане…" (the status screen readers hear), with a few words about what is being
 * got ready changing beside it (for the eyes only). With less motion, by the system or in
 * "Достъпност", the finished drawing lies still and the words do not change.
 */
export function LoadingSketch() {
  const { t } = useTranslation();
  const chosen = useDisplayStore((state) => state.preferences.reducedMotion);
  const still = chosen || readSystemPreferences().reducedMotion;
  const [line, setLine] = useState(0);
  const stageRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (still) return;
    const timer = setInterval(
      () => setLine((index) => (index + 1) % loadingLines.length),
      lineEvery,
    );
    return () => clearInterval(timer);
  }, [still]);

  // The drawing starts from its first line whenever the screen shows.
  useLayoutEffect(() => {
    const svg = stageRef.current;
    if (svg && typeof svg.setCurrentTime === 'function') svg.setCurrentTime(0);
  }, []);

  return (
    <div className="loading-sketch">
      <div className="loading-sketch__sheet" aria-hidden="true">
        <span className="loading-sketch__tape" />
        <svg
          ref={stageRef}
          className="loading-sketch__stage"
          viewBox="0 0 240 170"
          focusable="false"
          data-still={still || undefined}
        >
          <g>
            {washes.map((wash) => (
              <rect
                key={wash.colour}
                className="loading-sketch__wash"
                x={wash.x}
                y={wash.y}
                width={wash.width}
                height={wash.height}
                rx="3"
                fill={wash.colour}
                opacity={still ? 0.55 : 0}
              >
                {!still && (
                  <animate
                    attributeName="opacity"
                    values="0;0;0.55;0.55;0"
                    keyTimes="0;0.6;0.72;0.92;1"
                    dur={cycle}
                    repeatCount="indefinite"
                  />
                )}
              </rect>
            ))}
            {loadingStrokes.map((stroke, index) => {
              const { start, end } = timeline.strokes[index]!;
              return (
                <path
                  key={index}
                  className="loading-sketch__line"
                  d={pathOf(stroke)}
                  pathLength="1"
                  strokeDasharray="1"
                  strokeDashoffset={still ? 0 : 1}
                >
                  {!still && (
                    <animate
                      attributeName="stroke-dashoffset"
                      values="1;1;0;0"
                      keyTimes={`0;${start};${end};1`}
                      dur={cycle}
                      repeatCount="indefinite"
                    />
                  )}
                </path>
              );
            })}
            {!still && (
              <animate
                attributeName="opacity"
                values="1;1;0"
                keyTimes="0;0.92;1"
                dur={cycle}
                repeatCount="indefinite"
              />
            )}
          </g>
          {/* The pencil: its tip on the line being drawn, resting beside the sheet when still. */}
          <g transform={still ? 'translate(226 160)' : undefined}>
            {!still && (
              <animateMotion
                path={timeline.pencilPath}
                keyPoints={timeline.keyPoints}
                keyTimes={timeline.keyTimes}
                calcMode="linear"
                dur={cycle}
                repeatCount="indefinite"
              />
            )}
            <g className="loading-sketch__pencil" transform="rotate(-50)">
              <path d="M0 0 9-3.4V3.4Z" fill="var(--at-birch)" />
              <path d="M0 0 3.2-1.2V1.2Z" fill="var(--at-graphite)" />
              <rect x="9" y="-3.4" width="32" height="6.8" fill="var(--at-gold)" />
              <rect x="41" y="-3.4" width="3" height="6.8" fill="#b9b2a8" />
              <rect x="44" y="-3.4" width="6" height="6.8" rx="1.5" fill="var(--at-coral)" />
            </g>
          </g>
        </svg>
      </div>
      <p className="loading-sketch__name" aria-hidden="true">
        {t('app.name')}
      </p>
      <p className="loading-sketch__status" role="status">
        {t('common.loading')}
      </p>
      <p className="loading-sketch__line-text" aria-hidden="true">
        {t(`common.loadingLines.${loadingLines[line]!}`)}
      </p>
    </div>
  );
}
