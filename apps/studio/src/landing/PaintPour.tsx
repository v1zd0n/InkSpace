import { type CSSProperties, useId } from 'react';
import '@fontsource/sedgwick-ave-display/latin-400.css';

import { useLandingMotion } from './motion';
import {
  dripSeconds,
  drips,
  dripStart,
  lip,
  pourDone,
  pourTimes,
  puddle,
  splatPath,
  spreadAt,
  spreadRadius,
  stage,
  tiltAngle,
  word,
} from './pour';

const seconds = (value: number) => `${value.toFixed(2)}s`;
const span = ({ start, end }: { start: number; end: number }) => seconds(end - start);

/** The paint of the studio: its coral, and the gold and tangerine it fades to, like the logo. */
const paint = { coral: '#ec3f37', tangerine: '#ff8b5a', gold: '#ffd45a', ink: '#2a2522' };

/** Drops flung out of the puddle as it spreads, where they land (from its middle). */
const flung = [
  { dx: -372, dy: -96, r: 7 },
  { dx: -300, dy: 128, r: 5 },
  { dx: -96, dy: -150, r: 4 },
  { dx: 168, dy: 150, r: 6 },
  { dx: 348, dy: -128, r: 5 },
  { dx: 430, dy: 70, r: 7 },
] as const;

/** The sparkles of a finished piece, at its corners. */
const sparkles = [
  { x: 92, y: 92, size: 1.1 },
  { x: 918, y: 128, size: 0.8 },
] as const;

const sparkle = 'M0 -20 C2 -5 5 -2 20 0 C5 2 2 5 0 20 C-2 5 -5 2 -20 0 C-5 -2 -2 -5 0 -20 Z';

/** The name as one line of text, at the size and place of `word`. */
function Name({ className, filter }: { className: string; filter?: string }) {
  return (
    <text className={className} x={word.x} y={word.baseline} textAnchor="middle" filter={filter}>
      {word.text}
    </text>
  );
}

/**
 * A metal paint bucket, drawn so its lip – the right end of its rim, where the paint leaves it –
 * is at 0 0: the body hangs to the left and down from there. Its label turns round as it swings
 * in (`spin`), and the handle flops over when it tips.
 */
function Bucket({ ids }: { ids: (name: string) => string }) {
  return (
    <g className="bucket">
      <g className="bucket__handle">
        <path className="bucket__wire" d="M-196 14 C-192 -112 -8 -112 -4 14" />
        <rect className="bucket__grip" x="-126" y="-92" width="52" height="16" rx="8" />
      </g>
      {/* The body: a cone cut flat, rim at the top, a rounded bottom. */}
      <path
        d="M-200 0 L-180 186 A80 15 0 0 0 -20 186 L0 0 A100 18 0 0 1 -200 0 Z"
        fill={`url(#${ids('metal')})`}
      />
      <g clipPath={`url(#${ids('label')})`}>
        <g className="bucket__spin">
          {[-400, -200, 0].map((offset) => (
            <g key={offset} transform={`translate(${offset} 0)`}>
              <rect x="-200" y="56" width="200" height="96" fill="#fff8ec" />
              <rect x="-200" y="56" width="200" height="10" fill={paint.coral} />
              <path
                d="M-128 84 C-140 72 -118 62 -104 70 C-94 58 -70 64 -74 80 C-60 86 -66 108 -82 106 C-88 122 -112 118 -114 106 C-132 110 -142 92 -128 84 Z"
                fill={paint.coral}
              />
              <rect
                x="-190"
                y="124"
                width="70"
                height="7"
                rx="3.5"
                fill={paint.ink}
                opacity="0.7"
              />
              <rect
                x="-190"
                y="136"
                width="44"
                height="5"
                rx="2.5"
                fill={paint.ink}
                opacity="0.4"
              />
              <circle cx="-34" cy="96" r="9" fill={paint.gold} />
            </g>
          ))}
        </g>
        <rect x="-200" y="56" width="200" height="96" fill={`url(#${ids('shade')})`} />
      </g>
      <path className="bucket__band" d="M-197 30 A97 17 0 0 0 -3 30" />
      <path className="bucket__band" d="M-183 164 A83 15 0 0 0 -17 164" />
      {/* Paint that ran down the outside. */}
      <path
        d="M-168 10 C-166 40 -170 62 -164 74 C-158 84 -150 78 -152 66 C-154 50 -150 30 -148 12 Z"
        fill={paint.coral}
      />
      <path d="M-62 14 C-60 30 -64 44 -58 50 C-52 56 -46 50 -48 40 L-46 16 Z" fill={paint.coral} />
      <ellipse cx="-100" cy="0" rx="100" ry="18" className="bucket__rim" />
      <ellipse cx="-100" cy="1" rx="94" ry="14.5" fill={`url(#${ids('inside')})`} />
      <ellipse cx="-100" cy="6" rx="86" ry="10.5" fill={`url(#${ids('paint-top')})`} />
      <ellipse cx="-126" cy="3.5" rx="30" ry="3" fill="#ffffff" opacity="0.45" />
      <circle className="bucket__ear" cx="-196" cy="14" r="5.5" />
      <circle className="bucket__ear" cx="-4" cy="14" r="5.5" />
    </g>
  );
}

/**
 * The start of the start page: a bucket of the coral paint of the studio swings in over the
 * middle of the desk, tips over and pours one big puddle; the puddle spreads out, flinging drops,
 * and the name forms out of it as a graffiti piece – "Sketchy" in a sprayed hand, fading from gold
 * to coral, with a thick dark outline, a block shadow, white shines, a mist of spray round it and
 * two sparkles – while the bucket stands up and flies off to the side and a few drips run down.
 * With less motion the piece is simply there. Decoration: the logo and the title of the page say
 * the name in words.
 */
export function PaintPour() {
  const { still } = useLandingMotion();
  const id = useId();
  const ids = (name: string) => `${id}-${name}`;
  const timing = {
    '--enter': seconds(pourTimes.enter.start),
    '--enter-for': span(pourTimes.enter),
    '--tilt': seconds(pourTimes.tilt.start),
    '--tilt-for': span(pourTimes.tilt),
    '--stream': seconds(pourTimes.stream),
    '--puddle': seconds(pourTimes.puddle.start),
    '--puddle-for': span(pourTimes.puddle),
    '--spread': seconds(pourTimes.spread.start),
    '--spread-for': span(pourTimes.spread),
    '--upright': seconds(pourTimes.upright.start),
    '--upright-for': span(pourTimes.upright),
    '--away': seconds(pourTimes.away.start),
    '--away-for': span(pourTimes.away),
    '--tilt-angle': `${tiltAngle}deg`,
    '--drip-for': seconds(dripSeconds),
    '--word-size': `${word.size}px`,
  } as CSSProperties;
  const top = word.baseline - word.size * 0.62;

  return (
    <div className="pour" style={timing} aria-hidden="true">
      <svg className="pour__stage" viewBox={`0 0 ${stage.width} ${stage.height}`} focusable="false">
        <defs>
          {/* Wet paint: the stream, the puddle and the drops flow into each other, round off
              into a bevel lit from the top left, shine, and cast a soft shadow on the desk. */}
          <filter
            id={ids('paint')}
            x="-20%"
            y="-40%"
            width="140%"
            height="180%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="3" result="blur" />
            <feColorMatrix
              in="blur"
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
              result="goo"
            />
            <feGaussianBlur in="goo" stdDeviation="4" result="bump" />
            <feDiffuseLighting
              in="bump"
              surfaceScale="4"
              diffuseConstant="1.14"
              lightingColor="#ffffff"
              result="light"
            >
              <feDistantLight azimuth="225" elevation="60" />
            </feDiffuseLighting>
            <feComposite in="goo" in2="light" operator="arithmetic" k1="1" result="lit" />
            <feComposite in="lit" in2="goo" operator="in" result="body" />
            <feSpecularLighting
              in="bump"
              surfaceScale="4"
              specularConstant="1"
              specularExponent="22"
              lightingColor="#fff6e8"
              result="shine"
            >
              <fePointLight x="300" y="-200" z="320" />
            </feSpecularLighting>
            <feComposite in="shine" in2="goo" operator="in" result="gloss" />
            <feComposite in="body" in2="gloss" operator="arithmetic" k2="1" k3="0.8" result="wet" />
            <feGaussianBlur in="goo" stdDeviation="5" result="spread" />
            <feOffset in="spread" dx="4" dy="9" result="fallen" />
            <feFlood floodColor="#5a3418" floodOpacity="0.24" />
            <feComposite in2="fallen" operator="in" result="shadow" />
            <feMerge>
              <feMergeNode in="shadow" />
              <feMergeNode in="wet" />
            </feMerge>
          </filter>
          {/* The gloss of fresh spray paint on the letters, and a glint running over it. */}
          <filter id={ids('gloss')} colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceAlpha" stdDeviation="5" result="bump" />
            <feSpecularLighting
              in="bump"
              surfaceScale="5"
              specularConstant="0.9"
              specularExponent="26"
              lightingColor="#fff8ec"
              result="shine"
            >
              <fePointLight x="260" y="-160" z="300">
                {!still && (
                  <animate
                    attributeName="x"
                    values="260;1260;260"
                    keyTimes="0;0.55;1"
                    dur="2.6s"
                    begin={seconds(pourDone - 0.6)}
                    fill="freeze"
                  />
                )}
              </fePointLight>
            </feSpecularLighting>
            <feComposite in="shine" in2="SourceAlpha" operator="in" result="gloss" />
            <feComposite in="SourceGraphic" in2="gloss" operator="arithmetic" k2="1" k3="0.7" />
          </filter>
          {/* The mist round a sprayed piece: soft, speckled paint. */}
          <filter id={ids('spray')} x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="10" result="mist" />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.85"
              numOctaves="1"
              seed="3"
              result="noise"
            />
            <feColorMatrix
              in="noise"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.6 2"
              result="speckle"
            />
            <feComposite in="mist" in2="speckle" operator="in" />
          </filter>
          <filter id={ids('lift')} x="-40%" y="-40%" width="180%" height="200%">
            <feDropShadow
              dx="10"
              dy="24"
              stdDeviation="10"
              floodColor="#3c2814"
              floodOpacity="0.3"
            />
          </filter>
          {/* The fade of the piece: gold at the top, through tangerine, to coral at the foot. */}
          <linearGradient
            id={ids('fade')}
            x1="0"
            x2="0"
            y1={top}
            y2={word.baseline}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor={paint.gold} />
            <stop offset="0.42" stopColor={paint.tangerine} />
            <stop offset="0.8" stopColor={paint.coral} />
          </linearGradient>
          {/* A cylinder of brushed metal, lit from the left. */}
          <linearGradient
            id={ids('metal')}
            x1="-200"
            x2="0"
            y1="0"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#5b636b" />
            <stop offset="0.14" stopColor="#b8c1c9" />
            <stop offset="0.3" stopColor="#f3f6f8" />
            <stop offset="0.46" stopColor="#c3cbd2" />
            <stop offset="0.74" stopColor="#8a949c" />
            <stop offset="1" stopColor="#4a5158" />
          </linearGradient>
          <linearGradient
            id={ids('shade')}
            x1="-200"
            x2="0"
            y1="0"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor="#1f1a16" stopOpacity="0.55" />
            <stop offset="0.3" stopColor="#ffffff" stopOpacity="0.25" />
            <stop offset="0.55" stopColor="#1f1a16" stopOpacity="0" />
            <stop offset="1" stopColor="#1f1a16" stopOpacity="0.6" />
          </linearGradient>
          <radialGradient id={ids('inside')} cx="0.5" cy="0.2" r="0.8">
            <stop offset="0" stopColor="#5d6369" />
            <stop offset="1" stopColor="#2b2f33" />
          </radialGradient>
          <radialGradient id={ids('paint-top')} cx="0.35" cy="0.3" r="0.9">
            <stop offset="0" stopColor="#ff8a70" />
            <stop offset="0.6" stopColor={paint.coral} />
            <stop offset="1" stopColor="#c8352a" />
          </radialGradient>
          <clipPath id={ids('label')}>
            <path d="M-193.3 62 A93.3 16.5 0 0 0 -6.7 62 L-15.1 140 A84.9 15.5 0 0 1 -184.9 140 Z" />
          </clipPath>
          {/* How far the paint has spread out of the puddle: the name shows inside it. */}
          <mask
            id={ids('spread')}
            maskUnits="userSpaceOnUse"
            x="-200"
            y="-200"
            width={stage.width + 400}
            height={stage.height + 400}
          >
            <g transform={`translate(${puddle.x} ${puddle.y})`}>
              <path
                className="pour__spread"
                d={splatPath(spreadRadius, 11, 7, 0.16)}
                fill="#ffffff"
              />
            </g>
          </mask>
        </defs>

        <g className="pour__piece" mask={still ? undefined : `url(#${ids('spread')})`}>
          <Name className="pour__mist" filter={`url(#${ids('spray')})`} />
          <g transform="translate(9 11)">
            <Name className="pour__block" />
          </g>
          <Name className="pour__outline" />
          {drips.map((drip) => (
            <g
              key={drip.x}
              className="pour__drip"
              style={
                { '--d': seconds(dripStart(drip)), '--length': `${drip.length}px` } as CSSProperties
              }
            >
              <rect
                className="pour__drip-run"
                x={drip.x - drip.width / 2}
                y={drip.y - 8}
                width={drip.width}
                height={drip.length + 8}
                rx={drip.width / 2}
              />
              <circle
                className="pour__drop"
                cx={drip.x}
                cy={drip.y + drip.length}
                r={drip.width * 0.68}
              />
            </g>
          ))}
          <g fill={`url(#${ids('fade')})`} filter={`url(#${ids('gloss')})`}>
            <Name className="pour__word" />
          </g>
          <g transform="translate(-3 -4)">
            <Name className="pour__shine" />
          </g>
        </g>

        <g className="pour__flung" fill={paint.coral} filter={`url(#${ids('paint')})`}>
          {flung.map((drop) => (
            <circle
              key={drop.dx}
              className="pour__fling"
              cx={puddle.x + drop.dx}
              cy={puddle.y + drop.dy}
              r={drop.r}
              style={
                {
                  '--d': seconds(spreadAt(puddle.x + drop.dx, puddle.y + drop.dy) - 0.25),
                  '--dx': `${-drop.dx}px`,
                  '--dy': `${-drop.dy}px`,
                } as CSSProperties
              }
            />
          ))}
        </g>

        {sparkles.map((star) => (
          <path
            key={star.x}
            className="pour__sparkle"
            d={sparkle}
            transform={`translate(${star.x} ${star.y}) scale(${star.size})`}
          />
        ))}

        {!still && (
          <g className="pour__flow" fill={paint.coral} filter={`url(#${ids('paint')})`}>
            <g transform={`translate(${puddle.x} ${puddle.y}) scale(1 0.72)`}>
              <path className="pour__puddle" d={splatPath(puddle.radius, 9, 2, 0.09)} />
            </g>
            <g transform={`translate(${lip.x} ${lip.y})`}>
              <g className="pour__stream">
                <g className="pour__stream-end">
                  <rect x="-10" y="-6" width="20" height={puddle.y - lip.y + 6} rx="10" />
                </g>
              </g>
            </g>
          </g>
        )}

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
