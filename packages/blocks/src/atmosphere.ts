/**
 * The air of a scene or a section: snow, sparkles, fireflies, petals, confetti, leaves or stars,
 * drawn with CSS gradients on an empty element (no pictures, nothing to download). They drift in
 * for under four seconds when the page opens and then move only while it is scrolled, so nothing
 * moves by itself for more than five seconds (WCAG 2.2.2). Nothing moves in the editor, on paper
 * or for people who asked for less motion: then they simply hang in the air.
 */
export const atmospheres = [
  'none',
  'snow',
  'sparkles',
  'fireflies',
  'petals',
  'confetti',
  'leaves',
  'stars',
] as const;
export type Atmosphere = (typeof atmospheres)[number];

/** The empty element that carries the air, hidden from screen readers; '' for none. */
export function atmosphereHtml(kind: Atmosphere | undefined): string {
  return kind && kind !== 'none'
    ? `<span class="t-atmo t-atmo--${kind}" aria-hidden="true"></span>`
    : '';
}

const dot = (x: number, y: number, size: number, colour: string, soft = 0.4) =>
  `radial-gradient(circle at ${x}% ${y}%, ${colour} 0 ${size}px, transparent ${size + soft * size}px)`;

const ellipse = (x: number, y: number, w: number, h: number, colour: string) =>
  `radial-gradient(${w}px ${h}px at ${x}% ${y}%, ${colour} 0 60%, transparent 72%)`;

/** A field of particles: a list of gradients, tiled at a size, for one layer of the air. */
interface Field {
  images: string[];
  tile: string;
}

const white = 'rgb(255 255 255 / 92%)';
const glow = 'rgb(255 226 140 / 95%)';
const spot = 'rgb(255 250 220 / 95%)';
const petal = 'color-mix(in srgb, var(--color-accent) 55%, #ffd6e2)';
const leaf = 'color-mix(in srgb, var(--color-secondary) 70%, #d9a441)';

const fields: Record<Exclude<Atmosphere, 'none'>, [Field, Field]> = {
  snow: [
    {
      images: [
        dot(12, 18, 3, white),
        dot(46, 62, 2, white),
        dot(78, 30, 3, white),
        dot(64, 88, 2, white),
        dot(28, 78, 2.5, white),
      ],
      tile: '220px 240px',
    },
    {
      images: [
        dot(20, 40, 1.6, white),
        dot(70, 12, 1.4, white),
        dot(52, 70, 1.8, white),
        dot(88, 56, 1.4, white),
      ],
      tile: '140px 160px',
    },
  ],
  sparkles: [
    {
      images: [dot(18, 22, 2.4, spot, 1.6), dot(72, 64, 2, spot, 1.6), dot(40, 86, 1.6, spot, 1.6)],
      tile: '260px 220px',
    },
    {
      images: [dot(60, 20, 1.4, spot, 2), dot(14, 70, 1.2, spot, 2), dot(86, 44, 1.6, spot, 2)],
      tile: '180px 200px',
    },
  ],
  fireflies: [
    {
      images: [dot(22, 30, 3, glow, 2.2), dot(68, 58, 2.6, glow, 2.2), dot(44, 84, 2.2, glow, 2.2)],
      tile: '300px 260px',
    },
    {
      images: [dot(80, 18, 2, glow, 2.4), dot(30, 66, 1.8, glow, 2.4)],
      tile: '220px 240px',
    },
  ],
  petals: [
    {
      images: [
        ellipse(16, 24, 9, 5, petal),
        ellipse(70, 60, 7, 4, petal),
        ellipse(42, 86, 8, 5, petal),
      ],
      tile: '280px 260px',
    },
    {
      images: [ellipse(60, 16, 6, 3.5, petal), ellipse(22, 70, 7, 4, petal)],
      tile: '200px 220px',
    },
  ],
  confetti: [
    {
      images: [
        ellipse(14, 20, 4, 9, 'var(--color-primary)'),
        ellipse(58, 48, 9, 4, 'var(--color-accent)'),
        ellipse(80, 82, 4, 8, 'var(--color-secondary)'),
        ellipse(34, 76, 8, 4, 'var(--color-primary)'),
      ],
      tile: '260px 240px',
    },
    {
      images: [
        ellipse(70, 18, 3.5, 7, 'var(--color-accent)'),
        ellipse(26, 54, 7, 3.5, 'var(--color-secondary)'),
      ],
      tile: '180px 200px',
    },
  ],
  leaves: [
    {
      images: [
        ellipse(20, 26, 10, 5, leaf),
        ellipse(66, 62, 8, 4, leaf),
        ellipse(40, 88, 9, 4.5, leaf),
      ],
      tile: '300px 280px',
    },
    {
      images: [ellipse(78, 20, 7, 3.5, leaf), ellipse(28, 64, 8, 4, leaf)],
      tile: '220px 240px',
    },
  ],
  stars: [
    {
      images: [
        dot(10, 12, 1.4, white, 1.4),
        dot(44, 30, 1, white, 1.4),
        dot(72, 8, 1.6, white, 1.4),
        dot(88, 36, 1, white, 1.4),
        dot(26, 44, 1.2, white, 1.4),
      ],
      tile: '240px 200px',
    },
    {
      images: [
        dot(60, 20, 0.9, white, 1.6),
        dot(16, 30, 0.8, white, 1.6),
        dot(84, 14, 1, white, 1.6),
      ],
      tile: '160px 180px',
    },
  ],
};

/** How each air comes in when the page opens (each layer once, under four seconds). */
const entrances: Record<Exclude<Atmosphere, 'none'>, string> = {
  snow: 't-atmo-fall 3.6s cubic-bezier(0.2, 0.6, 0.4, 1) both',
  sparkles: 't-atmo-twinkle 1.2s ease-in-out 2 both',
  fireflies: 't-atmo-rise 3.4s ease-out both',
  petals: 't-atmo-drift 3.6s ease-out both',
  confetti: 't-atmo-fall 2.6s cubic-bezier(0.3, 0.7, 0.4, 1) both',
  leaves: 't-atmo-drift 3.6s ease-out both',
  stars: 't-atmo-twinkle 1.4s ease-in-out 2 both',
};

const layer = (kind: Exclude<Atmosphere, 'none'>, index: 0 | 1) => {
  const field = fields[kind][index];
  return `background-image: ${field.images.join(', ')}; background-size: ${field.tile};`;
};

/**
 * The CSS of every air. The element fills its scene or section (which is `position: relative`),
 * a little taller than it so the particles can fall into place; stars keep to the upper half.
 */
export const atmosphereCss = [
  ':where(.t-atmo) { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; }',
  ':where(.t-atmo)::before, :where(.t-atmo)::after { content: ""; position: absolute; inset: -12% 0 0; background-repeat: repeat; }',
  ':where(.t-atmo--stars)::before, :where(.t-atmo--stars)::after { inset: 0 0 45%; }',
  ...(Object.keys(fields) as Exclude<Atmosphere, 'none'>[]).flatMap((kind) => [
    `:where(.t-atmo--${kind})::before { ${layer(kind, 0)} }`,
    `:where(.t-atmo--${kind})::after { ${layer(kind, 1)} opacity: 0.8; }`,
  ]),
  // Fireflies and sparkles glow a little on dark scenes.
  ':where(.t-atmo--fireflies, .t-atmo--sparkles)::before { filter: drop-shadow(0 0 4px rgb(255 214 120 / 70%)); }',
  '@media screen and (prefers-reduced-motion: no-preference) {',
  '@keyframes t-atmo-fall { from { translate: 0 -12%; opacity: 0; } 20% { opacity: 1; } to { translate: 0 0; } }',
  '@keyframes t-atmo-rise { from { translate: 0 8%; opacity: 0; } 30% { opacity: 1; } to { translate: 0 0; } }',
  '@keyframes t-atmo-drift { from { translate: -6% -10%; opacity: 0; } 25% { opacity: 1; } to { translate: 0 0; } }',
  '@keyframes t-atmo-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }',
  ...(Object.keys(entrances) as Exclude<Atmosphere, 'none'>[]).flatMap((kind) => [
    `:where(.t-motion .t-atmo--${kind})::before { animation: ${entrances[kind]}; }`,
    `:where(.t-motion .t-atmo--${kind})::after { animation: ${entrances[kind]}; animation-delay: 0.4s; }`,
  ]),
  // After that the air moves only with the scrolling: it keeps falling (or rising) as the place
  // it belongs to goes up the screen.
  '@supports (animation-timeline: view()) {',
  '@keyframes t-atmo-scroll { from { translate: 0 0; } to { translate: 0 18%; } }',
  '@keyframes t-atmo-scroll-up { from { translate: 0 0; } to { translate: 0 -14%; } }',
  ':where(.t-motion .t-atmo) { animation: t-atmo-scroll linear both; animation-timeline: view(); animation-range: exit 0% exit 100%; }',
  ':where(.t-motion .t-atmo--fireflies, .t-motion .t-atmo--stars) { animation-name: t-atmo-scroll-up; }',
  '}',
  '}',
].join('\n');
