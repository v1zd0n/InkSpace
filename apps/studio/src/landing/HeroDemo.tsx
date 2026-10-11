import type { CSSProperties } from 'react';

const delay = (seconds: number) => ({ '--delay': `${seconds}s` }) as CSSProperties;

/**
 * The idea in one picture, on a loop: a sketch is drawn on the left, then the site it becomes
 * appears on the right. Decoration only (the text of the page says the same in words); with
 * "reduce motion" both halves are simply shown.
 */
export function HeroDemo() {
  return (
    <div className="hero-demo" aria-hidden="true">
      <div className="hero-demo__window">
        <div className="hero-demo__bar">
          <span />
          <span />
          <span />
        </div>
        <svg className="hero-demo__art" viewBox="0 0 640 380" focusable="false">
          <defs>
            <linearGradient id="hero-demo-brand" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff5a5a" />
              <stop offset="0.4" stopColor="#ff8b5a" />
              <stop offset="0.7" stopColor="#ffa95a" />
              <stop offset="1" stopColor="#ffd45a" />
            </linearGradient>
            <linearGradient id="hero-demo-photo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffe7dc" />
              <stop offset="1" stopColor="#ffd0bc" />
            </linearGradient>
            <pattern id="hero-demo-dots" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.2" fill="#e6dbd2" />
            </pattern>
          </defs>

          {/* The paper with the sketch */}
          <rect x="16" y="16" width="280" height="348" rx="14" fill="#fffdfb" />
          <rect x="16" y="16" width="280" height="348" rx="14" fill="url(#hero-demo-dots)" />
          <g className="hero-demo__ink">
            <path pathLength={1} style={delay(0.2)} d="M44 52 C90 47 140 56 196 49" />
            <path
              pathLength={1}
              style={delay(0.7)}
              d="M44 78 L268 77 L269 196 L45 198 Z M48 82 L264 193 M264 81 L49 194"
            />
            <path
              pathLength={1}
              style={delay(1.4)}
              d="M44 230 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 M44 258 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7 l11 -7 l11 7"
            />
            <path pathLength={1} style={delay(1.9)} d="M46 296 L148 295 L149 334 L45 336 Z" />
          </g>

          {/* The arrow between them */}
          <g className="hero-demo__arrow">
            <path d="M304 190 C316 178 324 178 336 190" />
            <path d="M328 184 L337 191 L327 196" />
          </g>

          {/* The site it becomes */}
          <rect x="344" y="16" width="280" height="348" rx="14" fill="#ffffff" />
          <g className="hero-demo__site">
            <g style={delay(2.5)}>
              <rect x="344" y="16" width="280" height="40" rx="14" fill="#fff4ee" />
              <circle cx="366" cy="36" r="8" fill="url(#hero-demo-brand)" />
              <rect x="382" y="32" width="52" height="8" rx="4" fill="#2a1205" />
              <rect x="560" y="30" width="44" height="12" rx="6" fill="#ffd0bc" />
            </g>
            <rect
              style={delay(2.65)}
              x="368"
              y="72"
              width="168"
              height="16"
              rx="8"
              fill="#2a1205"
            />
            <g style={delay(2.8)}>
              <rect x="368" y="100" width="232" height="104" rx="10" fill="url(#hero-demo-photo)" />
              <circle cx="560" cy="126" r="12" fill="#ffd45a" />
              <path
                d="M368 184 C410 158 446 170 482 182 S560 160 600 176 V194 Q600 204 590 204 H378 Q368 204 368 194 Z"
                fill="#ff8b5a"
              />
            </g>
            <g style={delay(2.95)}>
              <rect x="368" y="222" width="232" height="8" rx="4" fill="#e6dbd2" />
              <rect x="368" y="238" width="210" height="8" rx="4" fill="#e6dbd2" />
              <rect x="368" y="254" width="178" height="8" rx="4" fill="#e6dbd2" />
            </g>
            <g style={delay(3.1)}>
              <rect x="368" y="290" width="112" height="36" rx="10" fill="url(#hero-demo-brand)" />
              <rect x="392" y="304" width="64" height="8" rx="4" fill="#2a1205" />
            </g>
          </g>
        </svg>
      </div>
      {/* Small floating shapes around the window */}
      <span className="hero-demo__float hero-demo__float--one" />
      <span className="hero-demo__float hero-demo__float--two" />
      <span className="hero-demo__float hero-demo__float--three" />
    </div>
  );
}
