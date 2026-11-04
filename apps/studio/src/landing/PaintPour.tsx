import { type CSSProperties, useId } from 'react';

import { useLandingMotion } from './motion';
import {
  dripSeconds,
  drips,
  dripStart,
  guides,
  lip,
  pourTimes,
  puddle,
  splashes,
  splashSeconds,
  splatPath,
  spreadRadius,
  stage,
  tiltAngle,
  word,
} from './pour';

const seconds = (value: number) => `${value.toFixed(2)}s`;
const span = ({ start, end }: { start: number; end: number }) => seconds(end - start);

/** The paint of the studio: its coral, warming to tangerine along the name, like the logo. */
const coral = ['#ec3f37', '#fa4f48', '#ff6d4f'] as const;

/** The sparkles that come out when the paint has settled, gold like the ✦ of the chapters. */
const sparkles = [
  { x: 40, y: 166, size: 1.1 },
  { x: 612, y: 146, size: 0.6 },
  { x: 972, y: 196, size: 0.85 },
] as const;

const sparkle = 'M0 -20 C2 -5 5 -2 20 0 C5 2 2 5 0 20 C-2 5 -5 2 -20 0 C-5 -2 -2 -5 0 -20 Z';

/** The name as one line of text, at the size and place of `word`. */
function Name({ className, dx = 0, dy = 0 }: { className: string; dx?: number; dy?: number }) {
  return (
    <text className={className} x={word.x + dx} y={word.baseline + dy} textAnchor="middle">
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
              <rect x="-200" y="56" width="200" height="10" fill={coral[1]} />
              <path
                d="M-128 84 C-140 72 -118 62 -104 70 C-94 58 -70 64 -74 80 C-60 86 -66 108 -82 106 C-88 122 -112 118 -114 106 C-132 110 -142 92 -128 84 Z"
                fill={coral[1]}
              />
              <rect x="-190" y="124" width="70" height="7" rx="3.5" fill="#2a2522" opacity="0.7" />
              <rect x="-190" y="136" width="44" height="5" rx="2.5" fill="#2a2522" opacity="0.4" />
              <circle cx="-34" cy="96" r="9" fill="#ffd45a" />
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
        fill={coral[0]}
      />
      <path d="M-62 14 C-60 30 -64 44 -58 50 C-52 56 -46 50 -48 40 L-46 16 Z" fill={coral[0]} />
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
 * The start of the start page tells the idea of the studio – a sketch becomes the real thing. The
 * name is sketched in pencil (guide lines, then the letters twice and a little off); a bucket of
 * the coral paint of the studio swings in and lands one big puddle in the middle of the sketch
 * with a splash – drops fly out in arcs, rings run over the desk, the things on it jump (`Hero`);
 * the paint flows out of the puddle into the sketched letters, in the type and colours of the
 * logo, glossy enamel with the pencil showing at its edges; the letters wobble like jelly as they
 * settle, a glint runs over them and gold sparkles come out; the bucket stands up and flies off.
 * With less motion the name is simply there. Decoration: the logo and the title say the name.
 */
export function PaintPour() {
  const { still } = useLandingMotion();
  const id = useId();
  const ids = (name: string) => `${id}-${name}`;
  const timing = {
    '--sketch': seconds(pourTimes.sketch.start),
    '--sketch-for': span(pourTimes.sketch),
    '--enter': seconds(pourTimes.enter.start),
    '--enter-for': span(pourTimes.enter),
    '--tilt': seconds(pourTimes.tilt.start),
    '--tilt-for': span(pourTimes.tilt),
    '--stream': seconds(pourTimes.stream),
    '--impact': seconds(pourTimes.impact),
    '--puddle': seconds(pourTimes.puddle.start),
    '--puddle-for': span(pourTimes.puddle),
    '--spread': seconds(pourTimes.spread.start),
    '--spread-for': span(pourTimes.spread),
    '--upright': seconds(pourTimes.upright.start),
    '--upright-for': span(pourTimes.upright),
    '--away': seconds(pourTimes.away.start),
    '--away-for': span(pourTimes.away),
    '--settle': seconds(pourTimes.settle.start),
    '--settle-for': span(pourTimes.settle),
    '--shine': seconds(pourTimes.shine.start),
    '--splash-for': seconds(splashSeconds),
    '--tilt-angle': `${tiltAngle}deg`,
    '--drip-for': seconds(dripSeconds),
    '--word-size': `${word.size}px`,
  } as CSSProperties;
  const left = word.x - 462;
  const guide = { x1: left - 26, x2: word.x + 488, pathLength: 1 };

  return (
    <div className="pour" style={timing} aria-hidden="true">
      <svg className="pour__stage" viewBox={`0 0 ${stage.width} ${stage.height}`} focusable="false">
        <defs>
          {/* Enamel paint: the stream, the puddle, the drops and the letters flow into each
              other, their edges round off into a bevel lit from the top left, the bulges shine,
              and a soft shadow falls on the desk, like the shadow of everything else on it. */}
          <filter
            id={ids('paint')}
            x="-10%"
            y="-40%"
            width="120%"
            height="180%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="2.6" result="blur" />
            <feColorMatrix
              in="blur"
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6"
              result="goo"
            />
            <feGaussianBlur in="goo" stdDeviation="3.2" result="bump" />
            <feDiffuseLighting
              in="bump"
              surfaceScale="3.5"
              diffuseConstant="1.14"
              lightingColor="#ffffff"
              result="light"
            >
              <feDistantLight azimuth="225" elevation="62" />
            </feDiffuseLighting>
            <feComposite in="goo" in2="light" operator="arithmetic" k1="1" result="lit" />
            <feComposite in="lit" in2="goo" operator="in" result="body" />
            <feSpecularLighting
              in="bump"
              surfaceScale="4"
              specularConstant="0.95"
              specularExponent="24"
              lightingColor="#fff6e8"
              result="shine"
            >
              <fePointLight x="250" y="-220" z="320">
                {!still && (
                  <animate
                    attributeName="x"
                    values="250;1250;250"
                    keyTimes="0;0.6;1"
                    dur={span(pourTimes.shine)}
                    begin={seconds(pourTimes.shine.start)}
                    fill="freeze"
                  />
                )}
              </fePointLight>
            </feSpecularLighting>
            <feComposite in="shine" in2="goo" operator="in" result="gloss" />
            <feComposite
              in="body"
              in2="gloss"
              operator="arithmetic"
              k2="1"
              k3="0.75"
              result="wet"
            />
            <feGaussianBlur in="goo" stdDeviation="5" result="spread" />
            <feOffset in="spread" dx="4" dy="9" result="fallen" />
            <feFlood floodColor="#5a3418" floodOpacity="0.24" />
            <feComposite in2="fallen" operator="in" result="shadow" />
            <feMerge>
              <feMergeNode in="shadow" />
              <feMergeNode in="wet" />
            </feMerge>
          </filter>
          {/* Pencil on paper: a line that wavers a little, with the grain of the desk in it. */}
          <filter id={ids('pencil')} x="-5%" y="-20%" width="110%" height="140%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.03"
              numOctaves="2"
              seed="4"
              result="waver"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="waver"
              scale="5"
              xChannelSelector="R"
              yChannelSelector="G"
              result="drawn"
            />
            <feTurbulence
              type="fractalNoise"
              baseFrequency="1.2"
              numOctaves="1"
              seed="9"
              result="grain"
            />
            <feColorMatrix
              in="grain"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.9"
              result="tooth"
            />
            <feComposite in="drawn" in2="tooth" operator="in" />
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
          <linearGradient
            id={ids('coral')}
            x1={left}
            x2={left + 924}
            y1="0"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0" stopColor={coral[0]} />
            <stop offset="0.5" stopColor={coral[1]} />
            <stop offset="1" stopColor={coral[2]} />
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
            <stop offset="0.6" stopColor={coral[1]} />
            <stop offset="1" stopColor="#c8352a" />
          </radialGradient>
          <clipPath id={ids('label')}>
            <path d="M-193.3 62 A93.3 16.5 0 0 0 -6.7 62 L-15.1 140 A84.9 15.5 0 0 1 -184.9 140 Z" />
          </clipPath>
          {/* How far the paint has flowed out of the puddle: the letters fill inside it. */}
          <mask
            id={ids('flow')}
            maskUnits="userSpaceOnUse"
            x="-200"
            y="-200"
            width={stage.width + 400}
            height={stage.height + 400}
          >
            <g transform={`translate(${puddle.x} ${puddle.y})`}>
              <path
                className="pour__flow"
                d={splatPath(spreadRadius, 11, 7, 0.16)}
                fill="#ffffff"
              />
            </g>
          </mask>
        </defs>

        {!still && (
          <g className="pour__ripples" stroke={coral[1]}>
            {[0, 1].map((ring) => (
              <ellipse
                key={ring}
                className="pour__ripple"
                cx={puddle.x}
                cy={puddle.y + 30}
                rx="170"
                ry="56"
              />
            ))}
          </g>
        )}

        <g className="pour__sketch" filter={`url(#${ids('pencil')})`}>
          <line className="pour__guide" {...guide} y1={guides.capitals} y2={guides.capitals} />
          <line
            className="pour__guide pour__guide--small"
            {...guide}
            y1={guides.small}
            y2={guides.small}
          />
          <line className="pour__guide" {...guide} y1={word.baseline} y2={word.baseline} />
          <Name className="pour__outline" dx={-6} dy={-5} />
          <Name className="pour__outline pour__outline--again" dx={5} dy={3} />
        </g>

        <g className="pour__paint" fill={`url(#${ids('coral')})`} filter={`url(#${ids('paint')})`}>
          <g className="pour__settle">
            <g mask={still ? undefined : `url(#${ids('flow')})`}>
              <Name className="pour__word" />
            </g>
          </g>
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
                r={drip.width * 0.66}
              />
            </g>
          ))}
          {splashes.map((drop) => (
            <g
              key={drop.x}
              className="pour__splash"
              style={
                {
                  '--from-x': `${puddle.x - drop.x}px`,
                  '--from-y': `${puddle.y - drop.y}px`,
                  '--peak': `${Math.min(puddle.y, drop.y) - drop.rise - drop.y}px`,
                } as CSSProperties
              }
            >
              <circle className="pour__splash-drop" cx={drop.x} cy={drop.y} r={drop.r} />
            </g>
          ))}
          {!still && (
            <>
              <g transform={`translate(${puddle.x} ${puddle.y}) scale(1 0.72)`}>
                <path className="pour__puddle" d={splatPath(puddle.radius, 9, 2, 0.09)} />
              </g>
              <g transform={`translate(${lip.x} ${lip.y})`} fill={coral[1]}>
                <g className="pour__stream">
                  <g className="pour__stream-end">
                    <rect x="-10" y="-6" width="20" height={puddle.y - lip.y + 6} rx="10" />
                  </g>
                </g>
              </g>
            </>
          )}
        </g>

        {sparkles.map((star) => (
          <g key={star.x} transform={`translate(${star.x} ${star.y}) scale(${star.size})`}>
            <path className="pour__sparkle" d={sparkle} />
          </g>
        ))}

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
