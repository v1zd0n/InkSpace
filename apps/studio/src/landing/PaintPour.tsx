import { type CSSProperties, useId } from 'react';

import { useLandingMotion } from './motion';
import {
  dripSeconds,
  drips,
  dripStart,
  lip,
  pourDone,
  pouredAt,
  pourTimes,
  stage,
  tiltAngle,
  word,
} from './pour';

const seconds = (value: number) => `${value.toFixed(2)}s`;

/** Splashes of paint around the letters, popping out as the stream passes them. */
const splashes = [
  { x: 186, y: 300, r: 6 },
  { x: 236, y: 498, r: 4 },
  { x: 352, y: 290, r: 5 },
  { x: 470, y: 508, r: 7 },
  { x: 598, y: 296, r: 4 },
  { x: 712, y: 502, r: 5 },
  { x: 822, y: 286, r: 6 },
  { x: 930, y: 452, r: 4 },
] as const;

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
              <rect x="-200" y="56" width="200" height="96" fill="#fbf3e2" />
              <path
                d="M-128 84 C-140 72 -118 62 -104 70 C-94 58 -70 64 -74 80 C-60 86 -66 108 -82 106 C-88 122 -112 118 -114 106 C-132 110 -142 92 -128 84 Z"
                fill="#e2342c"
              />
              <rect x="-190" y="124" width="70" height="7" rx="3.5" fill="#2a2522" opacity="0.7" />
              <rect x="-190" y="136" width="44" height="5" rx="2.5" fill="#2a2522" opacity="0.4" />
              <circle cx="-34" cy="96" r="9" fill="#e2342c" />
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
        fill="#d42a24"
      />
      <path d="M-62 14 C-60 30 -64 44 -58 50 C-52 56 -46 50 -48 40 L-46 16 Z" fill="#d42a24" />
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
 * The start of the start page: a bucket of red paint swings in, tips over and pours the name
 * along the desk – "Sketchy", in wet, glossy paint that runs down in drips – then stands up and
 * flies off to the side. With less motion (or "Спри анимациите") the name is simply there.
 * Decoration: the logo and the title of the page say the name in words.
 */
export function PaintPour() {
  const { still } = useLandingMotion();
  const id = useId();
  const ids = (name: string) => `${id}-${name}`;
  const { sweep } = pourTimes;
  const distance = sweep.to - sweep.from;
  const timing = {
    '--enter': seconds(pourTimes.enter.start),
    '--enter-for': seconds(pourTimes.enter.end - pourTimes.enter.start),
    '--tilt': seconds(pourTimes.tilt.start),
    '--tilt-for': seconds(pourTimes.tilt.end - pourTimes.tilt.start),
    '--stream': seconds(pourTimes.stream),
    '--sweep': seconds(sweep.start),
    '--sweep-for': seconds(sweep.end - sweep.start),
    '--distance': `${distance}px`,
    '--upright': seconds(pourTimes.upright.start),
    '--upright-for': seconds(pourTimes.upright.end - pourTimes.upright.start),
    '--away': seconds(pourTimes.away.start),
    '--away-for': seconds(pourTimes.away.end - pourTimes.away.start),
    '--tilt-angle': `${tiltAngle}deg`,
    '--drip-for': seconds(dripSeconds),
  } as CSSProperties;

  return (
    <div className="pour" style={timing} aria-hidden="true">
      <svg className="pour__stage" viewBox={`0 0 ${stage.width} ${stage.height}`} focusable="false">
        <defs>
          {/* Wet paint: soft blobs that flow into each other, lit from the top left, a shine on
              every bulge, and a shadow on the desk. */}
          <filter
            id={ids('paint')}
            x="-10%"
            y="-30%"
            width="120%"
            height="160%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              type="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 28 -12"
              result="goo"
            />
            <feGaussianBlur in="goo" stdDeviation="4.5" result="bump" />
            <feDiffuseLighting
              in="bump"
              surfaceScale="5"
              diffuseConstant="1.05"
              lightingColor="#ffffff"
              result="light"
            >
              <feDistantLight azimuth="235" elevation="58" />
            </feDiffuseLighting>
            <feComposite in="goo" in2="light" operator="arithmetic" k1="1" result="lit" />
            <feComposite in="lit" in2="goo" operator="in" result="body" />
            <feSpecularLighting
              in="bump"
              surfaceScale="6"
              specularConstant="1.1"
              specularExponent="28"
              lightingColor="#fff4ec"
              result="shine"
            >
              <fePointLight x="250" y="-160" z="300">
                {!still && (
                  <animate
                    attributeName="x"
                    values="250;1250;250"
                    keyTimes="0;0.55;1"
                    dur="2.6s"
                    begin={seconds(pourDone - 0.6)}
                    fill="freeze"
                  />
                )}
              </fePointLight>
            </feSpecularLighting>
            <feComposite in="shine" in2="goo" operator="in" result="gloss" />
            <feComposite in="body" in2="gloss" operator="arithmetic" k2="1" k3="0.9" result="wet" />
            <feGaussianBlur in="goo" stdDeviation="6" result="spread" />
            <feOffset in="spread" dx="7" dy="12" result="fallen" />
            <feFlood floodColor="#5b1d0e" floodOpacity="0.32" />
            <feComposite in2="fallen" operator="in" result="shadow" />
            <feMerge>
              <feMergeNode in="shadow" />
              <feMergeNode in="wet" />
            </feMerge>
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
            <stop offset="0" stopColor="#ff5a4a" />
            <stop offset="0.6" stopColor="#de2b23" />
            <stop offset="1" stopColor="#a8170f" />
          </radialGradient>
          <clipPath id={ids('label')}>
            <path d="M-193.3 62 A93.3 16.5 0 0 0 -6.7 62 L-15.1 140 A84.9 15.5 0 0 1 -184.9 140 Z" />
          </clipPath>
          {/* What the stream has poured so far: its right edge walks with the bucket. */}
          <clipPath id={ids('poured')}>
            <rect
              className="pour__sweep"
              x={still ? 0 : sweep.from + 28 - stage.width}
              y="0"
              width={stage.width}
              height={stage.height}
            />
          </clipPath>
        </defs>

        <g className="pour__paint" filter={`url(#${ids('paint')})`}>
          <text
            className="pour__word"
            x={word.x}
            y={word.baseline}
            textLength={word.width}
            lengthAdjust="spacingAndGlyphs"
            clipPath={still ? undefined : `url(#${ids('poured')})`}
          >
            {word.text}
          </text>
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
                r={drip.width * 0.62}
              />
            </g>
          ))}
          {splashes.map((splash) => (
            <circle
              key={splash.x}
              className="pour__splash"
              cx={splash.x}
              cy={splash.y}
              r={splash.r}
              style={{ '--d': seconds(pouredAt(splash.x) + 0.05) } as CSSProperties}
            />
          ))}
          {!still && (
            <g transform={`translate(${sweep.from} ${lip.y})`}>
              <g className="pour__sweep">
                <g className="pour__stream">
                  <g className="pour__stream-end">
                    <rect x="-10" y="-6" width="20" height={lip.fall + 6} rx="10" />
                    <ellipse cx="0" cy={lip.fall} rx="34" ry="22" />
                  </g>
                </g>
              </g>
            </g>
          )}
        </g>

        {!still && (
          <g transform={`translate(${sweep.from} ${lip.y})`}>
            <g className="pour__sweep">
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
          </g>
        )}
      </svg>
    </div>
  );
}
