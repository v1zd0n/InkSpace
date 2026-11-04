import { type CSSProperties, useId } from 'react';

import { useLandingMotion } from './motion';
import { landing, level, lip, pourTimes, stage, tiltAngle, wavePath, word } from './pour';

const seconds = (value: number) => `${value.toFixed(2)}s`;
const span = ({ start, end }: { start: number; end: number }) => seconds(end - start);

/** A four-pointed star, like the ones round the kickers of the chapters, 1 unit out. */
const star = '0,-1 0.24,-0.24 1,0 0.24,0.24 0,1 -0.24,0.24 -1,0 -0.24,-0.24';

/** The stars that come out round the finished name. */
const stars = [
  { x: 10, y: 196, size: 24 },
  { x: 48, y: 140, size: 12 },
  { x: 984, y: 200, size: 19 },
] as const;

/** The stroke drawn under the titles of the page (`DeskHead`), as wide as the middle of the name. */
const stroke = 'M220 380 C366 362 520 392 780 368';

/** The name as one line of text, at the size and place of `word`. */
function Name({ className }: { className: string }) {
  return (
    <text className={className} x={word.x} y={word.baseline} textAnchor="middle">
      {word.text}
    </text>
  );
}

/**
 * A paint bucket drawn like the rest of the desk – flat colours in a graphite line – so its lip,
 * the right end of its rim where the paint leaves it, is at 0 0: the body hangs to the left and
 * down from there. Its label turns round as it swings in (`spin`), and the handle flops over when
 * it tips.
 */
function Bucket({ ids }: { ids: (name: string) => string }) {
  const body = 'M-200 0 L-182 178 Q-100 200 -18 178 L0 0 Q-100 24 -200 0 Z';
  return (
    <g className="bucket">
      <clipPath id={ids('body')}>
        <path d={body} />
      </clipPath>
      <g className="bucket__handle">
        <path className="bucket__wire" d="M-194 12 C-190 -110 -10 -110 -6 12" />
        <rect className="bucket__grip" x="-128" y="-94" width="56" height="18" rx="9" />
      </g>
      <path className="bucket__body" d={body} />
      <g clipPath={`url(#${ids('body')})`}>
        <rect className="bucket__light" x="-170" y="-10" width="26" height="220" />
        <rect className="bucket__dark" x="-46" y="-10" width="50" height="220" />
        <rect className="bucket__label" x="-210" y="62" width="220" height="70" />
        <g className="bucket__spin">
          {[-400, -200, 0].map((offset) => (
            <polygon
              key={offset}
              className="bucket__star"
              points={star}
              transform={`translate(${offset - 100} 97) scale(22)`}
            />
          ))}
        </g>
        <path className="bucket__line" d="M-210 62 H10 M-210 132 H10" />
      </g>
      <path className="bucket__outline" d={body} />
      {/* Paint that ran down the outside. */}
      <path
        className="bucket__drip"
        d="M-164 6 C-164 34 -168 52 -160 60 C-152 66 -146 58 -148 48 C-150 34 -148 18 -146 8"
      />
      <ellipse className="bucket__rim" cx="-100" cy="0" rx="100" ry="18" />
      <ellipse className="bucket__paint" cx="-100" cy="4" rx="84" ry="11" />
      <ellipse cx="-128" cy="2" rx="22" ry="3" fill="#fff8ec" opacity="0.7" />
      <circle className="bucket__ear" cx="-194" cy="12" r="6" />
      <circle className="bucket__ear" cx="-6" cy="12" r="6" />
    </g>
  );
}

/**
 * The start of the start page, drawn flat like the rest of the desk: the outlines of the name are
 * drawn in graphite; a bucket of the coral of the studio swings in, tips over and pours into the
 * letters, and the paint rises inside them, its surface waving, until they are full; the bucket
 * rises off and flies away, the full letters snap onto their hard shadow like the buttons of the
 * page (and the things on the desk jump), the coral stroke of the titles is drawn under them and
 * stars come out. With less motion the name is simply there. Decoration: the logo and the title
 * of the page say the name in words.
 */
export function PaintPour() {
  const { still } = useLandingMotion();
  const id = useId();
  const ids = (name: string) => `${id}-${name}`;
  const timing = {
    '--outline': seconds(pourTimes.outline.start),
    '--outline-for': span(pourTimes.outline),
    '--enter': seconds(pourTimes.enter.start),
    '--enter-for': span(pourTimes.enter),
    '--tilt': seconds(pourTimes.tilt.start),
    '--tilt-for': span(pourTimes.tilt),
    '--stream': seconds(pourTimes.stream),
    '--fill': seconds(pourTimes.fill.start),
    '--fill-for': span(pourTimes.fill),
    '--level-from': `${level.from}px`,
    '--level-to': `${level.to}px`,
    '--upright': seconds(pourTimes.upright.start),
    '--upright-for': span(pourTimes.upright),
    '--away': seconds(pourTimes.away.start),
    '--away-for': span(pourTimes.away),
    '--snap': seconds(pourTimes.snap.start),
    '--snap-for': span(pourTimes.snap),
    '--stroke': seconds(pourTimes.stroke.start),
    '--stroke-for': span(pourTimes.stroke),
    '--stars': seconds(pourTimes.stars),
    '--tilt-angle': `${tiltAngle}deg`,
    '--word-size': `${word.size}px`,
  } as CSSProperties;

  return (
    <div className="pour" style={timing} aria-hidden="true">
      <svg className="pour__stage" viewBox={`0 0 ${stage.width} ${stage.height}`} focusable="false">
        <defs>
          <filter id={ids('lift')} x="-40%" y="-40%" width="180%" height="200%">
            <feDropShadow
              dx="8"
              dy="20"
              stdDeviation="9"
              floodColor="#3c2814"
              floodOpacity="0.28"
            />
          </filter>
          {/* The edge of the letters only: the type draws its letters from pieces that overlap,
              so a line round each piece would cross the inside of the k, the e or the h. A ring
              just outside the letters keeps the line round the whole letter and nothing else. */}
          <filter id={ids('ring')} x="-5%" y="-20%" width="110%" height="140%">
            <feMorphology in="SourceAlpha" operator="dilate" radius="4.2" result="grown" />
            <feComposite in="grown" in2="SourceAlpha" operator="out" result="ring" />
            <feFlood floodColor="#ffffff" />
            <feComposite in2="ring" operator="in" />
          </filter>
          <mask
            id={ids('edge')}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width={stage.width}
            height={stage.height}
          >
            <g className="pour__name-mask" filter={`url(#${ids('ring')})`}>
              <Name className="pour__mask-text" />
            </g>
          </mask>
          {/* The paint inside the letters, up to its waving surface. */}
          <clipPath id={ids('paint')}>
            <path className="pour__level" d={wavePath(-240, 1240, 120, 9, 700)} />
          </clipPath>
        </defs>

        <path className="pour__stroke" d={stroke} pathLength={1} />
        {stars.map((spot) => (
          <polygon
            key={spot.x}
            className="pour__star"
            points={star}
            transform={`translate(${spot.x} ${spot.y}) scale(${spot.size})`}
          />
        ))}

        <g className="pour__name">
          <g className="pour__shadow">
            <Name className="pour__shadow-text" />
          </g>
          <g clipPath={still ? undefined : `url(#${ids('paint')})`}>
            <Name className="pour__fill" />
          </g>
          {/* Into the letters, under their line. */}
          {!still && (
            <g transform={`translate(${lip.x} ${lip.y})`}>
              <g className="pour__stream">
                <g className="pour__stream-end">
                  <rect x="-9" y="-4" width="18" height={landing.y - lip.y + 4} rx="9" />
                </g>
              </g>
            </g>
          )}
          <g mask={`url(#${ids('edge')})`}>
            <Name className="pour__outline" />
          </g>
        </g>

        {!still && (
          <g transform={`translate(${lip.x} ${lip.y})`}>
            <g className="pour__away">
              <g className="pour__enter">
                <g className="pour__tilt">
                  <g className="pour__upright" filter={`url(#${ids('lift')})`}>
                    <Bucket ids={ids} />
                  </g>
                </g>
              </g>
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
