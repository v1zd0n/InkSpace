import type { CSSProperties, ReactNode } from 'react';

/**
 * A child's drawing around the title of the start page: a sun with a face, clouds, a kite,
 * birds, a butterfly, a house with smoke from the chimney, a tree with apples, grass and flowers.
 * Each outline is drawn like a crayon line (`.ink`, `stroke-dashoffset`) and coloured in with
 * crayon hatching (`.crayon`) after it, at its own time (`--d`, seconds). All of it is decoration,
 * hidden from screen readers.
 *
 * What keeps moving once drawn (the sun's rays, the kite, the birds, the butterfly, the tree, the
 * smoke) is a whole `<svg>` of its own: the browser turns or moves the finished picture without
 * drawing its rough crayon edges again for every frame.
 */

/** Crayon colours, as a child's box of crayons has them. */
export const crayons = {
  yellow: '#ffc93a',
  orange: '#ff8a3d',
  red: '#e5483a',
  pink: '#f48fb1',
  purple: '#9a7ad6',
  green: '#59ab45',
  leaf: '#3d8a3a',
  blue: '#4f9fe3',
  sky: '#a8d3f5',
  brown: '#9a5a33',
  graphite: '#3a332e',
} as const;

type Crayon = keyof typeof crayons;

const at = (seconds: number) => ({ '--d': `${seconds}s` }) as CSSProperties;

/** A crayon outline that draws itself. */
function Ink({
  d,
  color,
  delay,
  width = 4,
}: {
  d: string;
  color: Crayon;
  delay: number;
  width?: number;
}) {
  return (
    <path
      className="ink"
      d={d}
      pathLength={1}
      stroke={crayons[color]}
      strokeWidth={width}
      style={at(delay)}
    />
  );
}

/** A shape coloured in with crayon hatching after its outline. */
function Crayon({ d, color, delay }: { d: string; color: Crayon; delay: number }) {
  return <path className="crayon" d={d} fill={`url(#hatch-${color})`} style={at(delay)} />;
}

/** The hatching patterns and the rough edge of crayon and pencil, shared by every drawing. */
export function DrawingDefs() {
  return (
    <svg className="drawing-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter id="pencil" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="2"
            seed="4"
            result="grain"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="grain"
            scale="2.4"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id="crayon" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.55"
            numOctaves="3"
            seed="9"
            result="grain"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="grain"
            scale="3.2"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        {(Object.keys(crayons) as Crayon[]).map((name, index) => (
          <pattern
            key={name}
            id={`hatch-${name}`}
            width="9"
            height="9"
            patternUnits="userSpaceOnUse"
            patternTransform={`rotate(${index % 2 ? 38 : 52})`}
          >
            <path
              d="M0 4.5 H9"
              stroke={crayons[name]}
              strokeWidth="5.4"
              strokeLinecap="round"
              opacity="0.85"
            />
          </pattern>
        ))}
      </defs>
    </svg>
  );
}

function Drawing({
  className,
  viewBox,
  children,
}: {
  className: string;
  viewBox: string;
  children: ReactNode;
}) {
  return (
    <svg className={`drawing ${className}`} viewBox={viewBox} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/** The rays of the sun, a little uneven, as a child draws them. */
export function sunRays(count = 12): string {
  return Array.from({ length: count }, (_, index) => {
    const angle = (index / count) * Math.PI * 2 + (index % 3) * 0.04;
    const inner = 66 + (index % 2) * 3;
    const outer = 96 + ((index * 7) % 3) * 6;
    const point = (radius: number) =>
      `${(110 + Math.cos(angle) * radius).toFixed(1)} ${(110 + Math.sin(angle) * radius).toFixed(1)}`;
    return `M${point(inner)} L${point(outer)}`;
  }).join(' ');
}

/** The sun: its rays turn slowly behind its face, so they are a picture of their own. */
export function Sun() {
  const face =
    'M110 58 C140 56 162 80 161 110 C160 140 138 162 108 160 C80 159 58 137 59 108 C60 80 82 59 110 58 Z';
  return (
    <>
      <Drawing className="drawing--sun-rays" viewBox="0 0 220 220">
        <Ink d={sunRays()} color="orange" delay={0.9} width={5} />
      </Drawing>
      <SunFace face={face} />
    </>
  );
}

function SunFace({ face }: { face: string }) {
  return (
    <Drawing className="drawing--sun" viewBox="0 0 220 220">
      <Crayon d={face} color="yellow" delay={1.3} />
      <Ink d={face} color="orange" delay={0.4} width={5} />
      <Ink d="M93 100 L94 101 M127 99 L128 100" color="graphite" delay={1.6} width={7} />
      <Ink d="M90 122 C100 136 120 137 131 121" color="graphite" delay={1.8} />
      <Ink d="M80 120 L82 121 M140 119 L142 120" color="pink" delay={2} width={9} />
    </Drawing>
  );
}

export function Cloud({ delay = 0 }: { delay?: number }) {
  const shape =
    'M32 94 C10 94 8 64 31 60 C30 33 66 25 81 46 C90 21 133 18 143 46 C162 33 193 44 189 69 C211 73 209 99 186 99 Z';
  return (
    <Drawing className="drawing--cloud" viewBox="0 0 220 120">
      <Crayon d={shape} color="sky" delay={delay + 0.9} />
      <Ink d={shape} color="blue" delay={delay} />
    </Drawing>
  );
}

export function Kite() {
  const kite = 'M80 6 L132 64 L80 150 L28 64 Z';
  return (
    <Drawing className="drawing--kite" viewBox="0 0 160 270">
      <Crayon d="M80 6 L132 64 L80 64 Z M28 64 L80 64 L80 150 Z" color="pink" delay={2.2} />
      <Crayon d="M80 6 L80 64 L28 64 Z M80 64 L132 64 L80 150 Z" color="purple" delay={2.4} />
      <Ink d={kite} color="purple" delay={1.4} />
      <Ink d="M80 8 L80 148 M30 64 L130 64" color="purple" delay={1.9} width={3} />
      <Ink
        d="M80 150 C58 176 102 196 76 222 C60 240 86 252 70 266 M66 178 L80 168 M66 168 L80 178 M78 206 L92 196 M78 196 L92 206"
        color="red"
        delay={2.1}
        width={3}
      />
    </Drawing>
  );
}

export function Birds() {
  return (
    <Drawing className="drawing--birds" viewBox="0 0 170 70">
      <Ink d="M8 34 Q20 20 32 34 Q44 20 56 34" color="graphite" delay={2.6} width={3} />
      <Ink d="M70 18 Q80 8 90 18 Q100 8 110 18" color="graphite" delay={2.8} width={3} />
      <Ink d="M112 50 Q124 38 136 50 Q148 38 160 50" color="graphite" delay={3} width={3} />
    </Drawing>
  );
}

export function Butterfly() {
  const wings =
    'M50 40 C34 10 8 14 12 34 C15 48 34 50 50 42 C66 50 85 48 88 34 C92 14 66 10 50 40 Z M50 44 C40 56 26 66 32 74 C40 80 48 64 50 50 C52 64 60 80 68 74 C74 66 60 56 50 44 Z';
  return (
    <Drawing className="drawing--butterfly" viewBox="0 0 100 84">
      <Crayon d={wings} color="orange" delay={3.4} />
      <Ink d={wings} color="red" delay={2.8} width={3} />
      <Ink
        d="M50 22 L50 64 M50 24 C46 14 42 10 37 10 M50 24 C54 14 58 10 63 10"
        color="graphite"
        delay={3.2}
        width={3}
      />
    </Drawing>
  );
}

export function Sparkle({ color, delay }: { color: Crayon; delay: number }) {
  const star = 'M30 4 L35 25 L56 30 L35 35 L30 56 L25 35 L4 30 L25 25 Z';
  return (
    <Drawing className="drawing--sparkle" viewBox="0 0 60 60">
      <Crayon d={star} color={color} delay={delay + 0.5} />
      <Ink d={star} color={color} delay={delay} width={3} />
    </Drawing>
  );
}

export function Swirl({ color, delay }: { color: Crayon; delay: number }) {
  return (
    <Drawing className="drawing--swirl" viewBox="0 0 90 70">
      <Ink
        d="M8 52 C22 62 46 60 50 42 C54 26 36 18 28 30 C20 42 40 50 52 40 C64 30 70 14 84 10"
        color={color}
        delay={delay}
        width={3}
      />
    </Drawing>
  );
}

/** The house, and the smoke rising from its chimney as a picture of its own above it. */
export function House() {
  return (
    <>
      <HouseItself />
      <Drawing className="drawing--smoke" viewBox="180 -40 40 80">
        <Ink
          d="M199 34 C186 22 210 12 196 0 C186 -10 206 -20 198 -32"
          color="graphite"
          delay={2.6}
          width={3}
        />
      </Drawing>
    </>
  );
}

function HouseItself() {
  const walls = 'M46 114 L48 248 L234 246 L232 112 Z';
  const roof = 'M22 118 L140 24 L258 116 Z';
  return (
    <Drawing className="drawing--house" viewBox="0 -44 280 300">
      <Crayon d="M186 76 L186 40 L212 40 L212 96 Z" color="red" delay={1.8} />
      <Ink d="M186 76 L186 40 L212 40 L212 96" color="brown" delay={1.2} />
      <Crayon d={walls} color="yellow" delay={1.7} />
      <Ink d={walls} color="brown" delay={0.6} />
      <Crayon d={roof} color="red" delay={1.5} />
      <Ink d={roof} color="red" delay={0.9} />
      <Crayon d="M118 246 L120 176 L160 176 L162 246 Z" color="brown" delay={2} />
      <Ink d="M118 246 L120 176 L160 176 L162 246 M150 212 L151 213" color="brown" delay={1.4} />
      <Crayon
        d="M70 140 L106 138 L108 174 L72 176 Z M178 140 L214 138 L216 174 L180 176 Z"
        color="sky"
        delay={2.1}
      />
      <Ink
        d="M70 140 L106 138 L108 174 L72 176 Z M89 139 L90 175 M71 157 L107 156 M178 140 L214 138 L216 174 L180 176 Z M197 139 L198 175 M179 157 L215 156"
        color="blue"
        delay={1.6}
        width={3}
      />
      <Crayon
        d="M140 72 C132 62 118 70 127 82 L140 96 L153 82 C162 70 148 62 140 72 Z"
        color="pink"
        delay={2.3}
      />
      <Ink
        d="M140 72 C132 62 118 70 127 82 L140 96 L153 82 C162 70 148 62 140 72 Z"
        color="red"
        delay={1.9}
        width={3}
      />
    </Drawing>
  );
}

export function Tree() {
  const crown =
    'M120 22 C150 18 170 38 168 58 C196 58 214 84 202 108 C222 124 214 160 186 166 C184 190 156 204 134 192 C120 208 86 206 78 184 C50 188 30 166 40 142 C18 130 20 98 44 92 C40 64 64 48 84 54 C88 34 102 24 120 22 Z';
  const trunk = 'M104 316 C108 270 106 232 110 194 L132 194 C134 236 132 272 140 316 Z';
  const apples: [number, number][] = [
    [88, 108],
    [150, 92],
    [128, 148],
    [176, 130],
    [70, 150],
    [112, 70],
  ];
  return (
    <Drawing className="drawing--tree" viewBox="0 0 240 320">
      <Crayon d={trunk} color="brown" delay={1.6} />
      <Ink d={`${trunk} M120 236 C106 224 98 214 94 202`} color="brown" delay={1} />
      <Crayon d={crown} color="green" delay={2} />
      <Ink d={crown} color="leaf" delay={1.3} />
      {apples.map(([x, y], index) => (
        <circle
          key={`${x}-${y}`}
          className="apple"
          cx={x}
          cy={y}
          r="9"
          fill={crayons.red}
          style={at(2.4 + index * 0.12)}
        />
      ))}
    </Drawing>
  );
}

/** A flower: a stem with a leaf and round petals around a yellow middle. */
function Flower({
  x,
  color,
  delay,
  tall = 0,
}: {
  x: number;
  color: Crayon;
  delay: number;
  tall?: number;
}) {
  const top = 58 - tall;
  const petals = Array.from({ length: 6 }, (_, index) => {
    const angle = (index / 6) * Math.PI * 2;
    return [x + Math.cos(angle) * 11, top + Math.sin(angle) * 11] as const;
  });
  return (
    <g className="flower" style={at(delay)}>
      <Ink
        d={`M${x} 112 C${x - 3} 92 ${x + 4} 80 ${x} ${top} M${x} 92 C${x + 10} 84 ${x + 16} 86 ${x + 18} 80`}
        color="leaf"
        delay={delay}
        width={3}
      />
      {petals.map(([px, py]) => (
        <circle
          key={`${px}-${py}`}
          className="petal"
          cx={px}
          cy={py}
          r="8"
          fill={crayons[color]}
          style={at(delay + 0.4)}
        />
      ))}
      <circle
        className="petal"
        cx={x}
        cy={top}
        r="6.5"
        fill={crayons.yellow}
        style={at(delay + 0.55)}
      />
    </g>
  );
}

/** One stretch of the ground: wavy grass with blades, and flowers here and there. */
export function Ground({ part }: { part: number }) {
  const delay = 1.8 + part * 0.35;
  const colors: Crayon[] = ['red', 'purple', 'pink', 'orange', 'blue'];
  return (
    <Drawing className="drawing--ground" viewBox="0 0 400 130">
      <Crayon
        d="M0 108 C60 96 120 116 200 104 C280 92 340 114 400 104 L400 130 L0 130 Z"
        color="green"
        delay={delay + 0.6}
      />
      <Ink
        d="M0 108 C60 96 120 116 200 104 C280 92 340 114 400 104 M30 104 L36 88 L40 104 M118 108 L122 92 L128 108 M236 100 L242 84 L246 100 M318 104 L322 90 L328 104"
        color="leaf"
        delay={delay}
      />
      {part % 2 === 0 ? (
        <>
          <Flower x={76} color={colors[part % 5]!} delay={delay + 0.6} />
          <Flower x={290} color={colors[(part + 2) % 5]!} delay={delay + 0.9} tall={10} />
        </>
      ) : (
        <>
          <Flower x={170} color={colors[(part + 1) % 5]!} delay={delay + 0.7} tall={6} />
          <Flower x={356} color={colors[(part + 3) % 5]!} delay={delay + 1} />
        </>
      )}
    </Drawing>
  );
}

/** A frame drawn around the sheet, as if the whole hero were one drawing on paper. */
export function PaperFrame() {
  return (
    <svg
      className="paper-frame"
      viewBox="0 0 1000 600"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="paper-frame__line"
        d="M8 10 C250 6 520 13 992 8 C995 160 990 420 993 592 C700 596 300 590 7 593 C4 420 10 200 8 10"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
