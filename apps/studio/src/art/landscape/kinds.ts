import {
  circle,
  cypress,
  ellipse,
  glow,
  grass,
  heightAt,
  hill,
  meadow,
  mist,
  type Paint,
  paintSky,
  pine,
  polygon,
  rect,
  ridge,
  roundTree,
  sizes,
  W,
} from './brushwork';
import { type Hex, mix, withLight } from './colour';
import { type Point, ribbon, type Shape } from './shapes';

/** The three layers of a landscape, from the sky to the feet. */
export interface Painted {
  backdrop: Shape[];
  midground: Shape[];
  foreground: Shape[];
}

const midH = sizes.midground.height;
const frontH = sizes.foreground.height;
const backH = sizes.backdrop.height;

/** A value for each place of the words. */
const at = <T>(p: Paint, places: Record<Paint['space'], T>): T => places[p.space];
const many = (count: number, make: (index: number) => Shape[]): Shape[] =>
  Array.from({ length: count }, (_, index) => make(index)).flat();
const shape = (points: readonly (readonly [number, number])[], fill: Hex, opacity = 1): Shape => ({
  d: polygon(points.map(([x, y]) => ({ x, y }))),
  fill,
  opacity,
});

/** Things along a line, fewer where the words stand. */
function along(
  p: Paint,
  line: readonly Point[],
  count: number,
  make: (x: number, y: number) => Shape[],
): Shape[] {
  return Array.from({ length: count }, () => p.between(0, W))
    .filter((x) => p.random() > p.calm(x) * 0.75)
    .map((x) => ({ x, y: heightAt(line, x) }))
    .sort((a, b) => a.y - b.y)
    .flatMap(({ x, y }) => make(x, y));
}

/** A small house with a gable and a lit window. */
function house(p: Paint, x: number, y: number, size: number, near: number): Shape[] {
  const wall = mix(p.land(near), p.paper, p.dark ? 0.16 : 0.62);
  const roof = p.land(near, p.colours.primary);
  return [
    { d: rect(x, y - size * 0.6, size, size * 0.6), fill: wall },
    shape(
      [
        [x - size * 0.1, y - size * 0.58],
        [x + size * 0.5, y - size * 1.05],
        [x + size * 1.1, y - size * 0.58],
      ],
      roof,
    ),
    { d: rect(x + size * 0.74, y - size * 1.05, size * 0.13, size * 0.35), fill: roof },
    { d: rect(x + size * 0.18, y - size * 0.42, size * 0.2, size * 0.2), fill: p.lamp },
    {
      d: rect(x + size * 0.58, y - size * 0.42, size * 0.22, size * 0.42),
      fill: mix(roof, p.ink, 0.3),
    },
    glow(x + size * 0.28, y - size * 0.32, size * 0.7, p.lamp, p.dark ? 0.5 : 0.12),
  ];
}

function hills(p: Paint): Painted {
  const far = ridge(p, 700, 150, { waves: 1.3 });
  const farther = ridge(p, 640, 120, { waves: 2 });
  const first = ridge(p, 330, 150, { waves: 0.9 });
  const second = ridge(p, 520, 150, { waves: 1.2 });
  const houseX = at(p, { left: 1430, center: 1530, right: 470 });
  return {
    backdrop: [
      ...paintSky(p, 700),
      ...hill(p, farther, 0.1, backH),
      mist(p, 560, 220, 0.4),
      ...hill(p, far, 0.26, backH),
      mist(p, 720, 240, 0.4),
    ],
    midground: [
      ...hill(p, first, 0.46, midH),
      ...along(p, first, 26, (x, y) => cypress(p, x, y + 6, p.between(46, 96), 0.56)),
      ...house(p, houseX, heightAt(first, houseX) + 14, 92, 0.6),
      mist(p, 330, 240, 0.28),
      ...hill(p, second, 0.72, midH),
      ...along(p, second, 22, (x, y) => roundTree(p, x, y + 8, p.between(70, 130), 0.8)),
    ],
    foreground: meadow(p, true),
  };
}

/** A peak with a lit and a shaded side, and snow. */
function peak(
  p: Paint,
  x: number,
  base: number,
  wide: number,
  tall: number,
  near: number,
): Shape[] {
  const color = p.land(near);
  const top = base - tall;
  const jag = (dx: number, dy: number) => [x + dx * wide, top + dy * tall] as const;
  const [left, right] = [[x - wide, base] as const, [x + wide, base] as const];
  return [
    shape(
      [left, jag(-0.42, 0.44), jag(-0.3, 0.36), jag(0, 0), jag(0.26, 0.3), jag(0.36, 0.28), right],
      color,
    ),
    shape(
      [
        jag(0, 0),
        jag(0.1, 0.26),
        jag(-0.02, 0.5),
        jag(0.14, 0.78),
        jag(0.02, 1),
        right,
        jag(0.36, 0.28),
        jag(0.26, 0.3),
      ],
      mix(color, p.ink, 0.28),
      0.6,
    ),
    shape(
      [
        jag(0, 0),
        jag(0.2, 0.23),
        jag(0.12, 0.2),
        jag(0.06, 0.3),
        jag(-0.03, 0.21),
        jag(-0.12, 0.3),
        jag(-0.22, 0.27),
      ],
      mix(p.paper, p.sky.low, p.dark ? 0.35 : 0.1),
      0.92,
    ),
  ];
}

function mountains(p: Paint): Painted {
  const main = at(p, { left: 1370, center: 1500, right: 560 });
  const first = ridge(p, 400, 110, { waves: 1.1 });
  const second = ridge(p, 570, 110, { waves: 1.3 });
  const front = ridge(p, frontH * 0.7, 60, { waves: 1 });
  const sides = at(p, {
    left: [1480, 1620, 1760, 1880],
    right: [40, 160, 300, 420],
    center: [30, 150, 1770, 1890],
  });
  return {
    backdrop: [
      ...paintSky(p, 720),
      ...[220, 620, 1060, 1420, 1800].flatMap((x) =>
        peak(
          p,
          x + p.between(-70, 70),
          860,
          p.between(300, 400),
          p.between(260, 380) * (1 - p.calm(x) * 0.45),
          0.2,
        ),
      ),
      mist(p, 640, 260, 0.45),
      ...peak(p, main - 340, 900, 420, 430, 0.34),
      ...peak(p, main + 330, 900, 400, 400, 0.36),
      ...peak(p, main, 900, 540, 640, 0.42),
      mist(p, 780, 280, 0.5),
    ],
    midground: [
      ...hill(p, first, 0.56, midH),
      ...along(p, first, 70, (x, y) => pine(p, x, y + 10, p.between(50, 110), 0.62)),
      mist(p, 340, 260, 0.32),
      ...hill(p, second, 0.78, midH),
      ...along(p, second, 44, (x, y) => pine(p, x, y + 12, p.between(90, 170), 0.84)),
    ],
    foreground: [
      ...hill(p, front, 1, frontH),
      ...sides.flatMap((x) =>
        pine(p, x + p.between(-20, 20), heightAt(front, x) + 40, p.between(190, 260), 0.97),
      ),
      ...many(24, () => {
        const x = p.between(0, W);
        return [grass(p, x, heightAt(front, x) + 20, p.between(30, 60), p.land(0.92))];
      }),
    ],
  };
}

function forest(p: Paint): Painted {
  const back = ridge(p, 820, 70, { waves: 1.6 });
  const nearer = ridge(p, 900, 60);
  const first = ridge(p, 380, 90, { waves: 1.2 });
  const second = ridge(p, 560, 80, { waves: 1 });
  const front = ridge(p, frontH * 0.66, 56, { waves: 1 });
  const row = (line: readonly Point[], step: number, from: number, to: number, near: number) =>
    many(Math.ceil(W / step) + 1, (index) => {
      const x = index * step + p.between(-step / 2, step / 2);
      const tall = p.between(from, to) * (1 - p.calm(x) * 0.5);
      return p.random() > 0.3
        ? pine(p, x, heightAt(line, x) + 16, tall, near)
        : roundTree(p, x, heightAt(line, x) + 12, tall * 0.72, near);
    });
  return {
    backdrop: [
      ...paintSky(p, 780),
      ...row(back, 90, 260, 420, 0.16),
      mist(p, 600, 280, 0.55),
      ...row(nearer, 110, 300, 480, 0.3),
      mist(p, 760, 320, 0.55),
    ],
    midground: [
      ...row(first, 120, 200, 360, 0.5),
      ...hill(p, first, 0.52, midH),
      mist(p, 330, 240, 0.34),
      ...row(second, 170, 220, 340, 0.74),
      ...hill(p, second, 0.76, midH),
    ],
    foreground: [
      ...meadow(p, true),
      ...many(10, () => {
        const x = p.between(0, W);
        const y = heightAt(front, x) + 70;
        return [
          { d: rect(x - 5, y - 22, 10, 26), fill: mix(p.paper, p.sky.low, 0.2) },
          {
            d: `M${x - 22} ${y - 18}Q${x} ${y - 52} ${x + 22} ${y - 18}Z`,
            fill: p.random() > 0.5 ? p.colours.primary : p.colours.accent,
          },
          { d: circle(x - 6, y - 28, 3), fill: p.paper },
          { d: circle(x + 7, y - 25, 2.4), fill: p.paper },
        ];
      }),
    ],
  };
}

function sea(p: Paint): Painted {
  const horizon = 660;
  const water = (near: number) => mix(p.land(0.25 + near * 0.6), p.sky.middle, 0.3 * (1 - near));
  const towerX = at(p, { left: 1500, center: 1560, right: 400 });
  const sunX = at(p, { left: W * 0.72, center: W * 0.5, right: W * 0.28 });
  const out = p.space === 'right' ? 1 : -1;
  const cape: Point[] = [0, 60, 108, 128, 104, 52, 0].map((tall, index) => ({
    x: towerX - 330 + [0, 0.12, 0.28, 0.45, 0.62, 0.8, 1][index]! * 700,
    y: horizon + 14 - tall + p.between(-8, 8),
  }));
  const wave = (y: number, swell: number, near: number, height: number): Shape[] => {
    const phase = p.between(0, 6);
    const points: Point[] = [];
    for (let x = -60; x <= W + 60; x += 30)
      points.push({
        x,
        y: y + Math.sin(x / 88 + phase) * swell + Math.sin(x / 210 + phase * 2) * swell * 1.2,
      });
    return [
      { ...hill(p, points, near, height)[0]!, fill: water(near) },
      { d: ribbon(points, 4 + swell * 0.3), fill: p.paper, opacity: p.dark ? 0.28 : 0.6 },
    ];
  };
  const boat = (x: number, y: number, s: number): Shape[] => [
    {
      d: `M${x - s} ${y}L${x + s} ${y}L${x + s * 0.65} ${y + s * 0.38}L${x - s * 0.7} ${y + s * 0.38}Z`,
      fill: p.land(0.8, p.colours.primary),
    },
    shape(
      [
        [x - 2, y - s * 0.08],
        [x - 2, y - s * 1.7],
        [x - s * 0.85, y - s * 0.08],
      ],
      mix(p.paper, p.sky.low, p.dark ? 0.5 : 0.05),
    ),
    shape(
      [
        [x + 4, y - s * 0.08],
        [x + 4, y - s * 1.45],
        [x + s * 0.8, y - s * 0.08],
      ],
      mix(p.colours.accent, p.paper, 0.35),
    ),
  ];
  const towerY = heightAt(cape, towerX) + 12;
  const beam = p.time === 'night' || p.time === 'dusk';
  const red = p.land(0.8, p.colours.primary);
  const lighthouse: Shape[] = [
    ...(beam
      ? [
          {
            d: polygon([
              { x: towerX, y: towerY - 212 },
              { x: towerX + out * 1300, y: towerY - 400 },
              { x: towerX + out * 1300, y: towerY - 110 },
            ]),
            fill: {
              type: 'radial' as const,
              x: towerX,
              y: towerY - 212,
              r: 1150,
              stops: [
                { at: 0, color: p.lamp, opacity: 0.6 },
                { at: 1, color: p.lamp, opacity: 0 },
              ],
            },
          },
        ]
      : []),
    shape(
      [
        [towerX - 30, towerY],
        [towerX - 18, towerY - 196],
        [towerX + 18, towerY - 196],
        [towerX + 30, towerY],
      ],
      mix(p.paper, p.sky.low, p.dark ? 0.35 : 0.1),
    ),
    ...[40, 110].map((y, index) =>
      shape(
        [
          [towerX - 28 + index * 5, towerY - y],
          [towerX - 25 + index * 5, towerY - y - 36],
          [towerX + 25 - index * 5, towerY - y - 36],
          [towerX + 28 - index * 5, towerY - y],
        ],
        red,
      ),
    ),
    { d: rect(towerX - 16, towerY - 226, 32, 32), fill: p.lamp },
    shape(
      [
        [towerX - 24, towerY - 224],
        [towerX, towerY - 258],
        [towerX + 24, towerY - 224],
      ],
      red,
    ),
    glow(towerX, towerY - 210, beam ? 150 : 60, p.lamp, beam ? 0.7 : 0.3),
  ];
  const rocks = (side: number): Shape[] =>
    many(4, (index) => {
      const x = side < 0 ? index * 92 - 40 : W + 40 - index * 92;
      const s = 150 - index * 24;
      return [
        {
          d: `M${x - s} ${frontH}Q${x - s * 0.9} ${frontH - s * 0.9} ${x - s * 0.2} ${frontH - s * 1.1}Q${x + s * 0.7} ${frontH - s * 0.9} ${x + s} ${frontH}Z`,
          fill: p.land(1 - index * 0.05, mix(p.colours.primary, p.ink, 0.4)),
        },
      ];
    });
  return {
    backdrop: [
      ...paintSky(p, horizon),
      {
        d: rect(0, horizon, W, backH - horizon),
        fill: {
          type: 'linear',
          y1: horizon,
          y2: backH,
          stops: [
            { at: 0, color: mix(p.sky.low, water(0.2), 0.5) },
            { at: 1, color: water(0.75) },
          ],
        },
      },
      ...many(30, (index) => {
        const wide = 40 + index * 9;
        return [
          {
            d: ellipse(
              sunX + p.between(-wide, wide) * 0.5,
              horizon + 8 + index * 13,
              p.between(14, wide * 0.6),
              2.6,
            ),
            fill: p.sun,
            opacity: 0.75 - index * 0.02,
          },
        ];
      }),
      { d: polygon(cape), fill: p.land(0.5) },
      { d: ribbon(cape, 6), fill: mix(p.land(0.5), p.sun, 0.45), opacity: 0.4 },
      ...lighthouse,
      ...boat(towerX + out * 620, horizon + 70, 34),
      ...boat(towerX + out * 880, horizon + 34, 20),
    ],
    midground: [
      ...wave(330, 9, 0.5, midH),
      ...boat(at(p, { left: 1180, center: 1330, right: 760 }), 376, 62),
      ...wave(430, 12, 0.62, midH),
      ...wave(540, 15, 0.74, midH),
      ...wave(650, 18, 0.86, midH),
    ],
    foreground: [
      ...wave(190, 16, 0.93, frontH),
      ...(p.space === 'left' ? [] : rocks(-1)),
      ...(p.space === 'right' ? [] : rocks(1)),
      ...wave(300, 18, 1, frontH),
    ],
  };
}

/** A house of a street: its roof, and (near) its windows, flower boxes and awning. */
function townHouse(
  p: Paint,
  x: number,
  base: number,
  wide: number,
  tall: number,
  near: number,
  detail: boolean,
): Shape[] {
  const hues = [p.colours.primary, p.colours.secondary, p.colours.accent, p.paper];
  const lit = { night: 0.85, dusk: 0.6, dawn: 0.3, day: 0.12 }[p.time];
  const hue = hues[Math.floor(p.random() * hues.length)]!;
  const wall = detail ? mix(p.land(near, hue), p.paper, p.dark ? 0.06 : 0.4) : p.land(near);
  const roof = p.land(Math.min(1, near + 0.12), mix(p.colours.primary, p.ink, 0.2));
  const top = base - tall;
  const shapes: Shape[] = [
    { d: rect(x, top, wide, tall + 40), fill: wall },
    { d: rect(x + wide * 0.82, top, wide * 0.18, tall + 40), fill: p.ink, opacity: 0.12 },
    p.random() > 0.4
      ? shape(
          [
            [x - wide * 0.07, top + 4],
            [x + wide / 2, top - wide * p.between(0.38, 0.6)],
            [x + wide * 1.07, top + 4],
          ],
          roof,
        )
      : shape(
          [
            [x - wide * 0.05, top + 4],
            [x + wide * 0.1, top - wide * 0.26],
            [x + wide * 0.9, top - wide * 0.26],
            [x + wide * 1.05, top + 4],
          ],
          roof,
        ),
  ];
  if (p.random() > 0.5)
    shapes.push({
      d: rect(x + wide * 0.68, top - wide * 0.46, wide * 0.1, wide * 0.4),
      fill: roof,
    });
  if (!detail) return shapes;
  const columns = Math.max(2, Math.round(wide / 62));
  const rows = Math.max(1, Math.floor((tall - 60) / 78));
  const w = (wide / columns) * 0.42;
  for (let row = 0; row < rows; row += 1)
    for (let column = 0; column < columns; column += 1) {
      const wx = x + (wide / columns) * (column + 0.29);
      const wy = top + 26 + row * 78;
      const on = p.random() < lit;
      shapes.push(
        { d: rect(wx - 4, wy - 4, w + 8, w * 1.45 + 8), fill: mix(wall, p.paper, 0.45) },
        { d: rect(wx, wy, w, w * 1.45), fill: on ? p.lamp : mix(wall, p.ink, 0.55) },
      );
      if (on && p.dark) shapes.push(glow(wx + w / 2, wy + w * 0.7, w * 1.6, p.lamp, 0.35));
      if (row === rows - 1 && p.random() > 0.5)
        shapes.push(
          { d: ellipse(wx + w / 2, wy + w * 1.5, w * 0.8, 9), fill: p.land(0.8) },
          { d: circle(wx + w * 0.3, wy + w * 1.42, 5), fill: p.colours.primary },
          { d: circle(wx + w * 0.7, wy + w * 1.42, 5), fill: p.colours.accent },
        );
    }
  if (p.random() > 0.45) {
    const y = base - 92;
    const stripe = wide / 6;
    shapes.push(
      ...many(6, (index) => [
        shape(
          [
            [x + stripe * index, y],
            [x + stripe * (index + 1), y],
            [x + stripe * (index + 1) + 4, y + 34],
            [x + stripe * index - 4, y + 34],
          ],
          index % 2 ? p.paper : p.land(0.85, p.colours.primary),
        ),
      ]),
    );
  }
  return shapes;
}

function city(p: Paint): Painted {
  const street = (base: number, from: number, to: number, near: number, detail: boolean) => {
    const shapes: Shape[] = [];
    for (let x = -30; x < W;) {
      const wide = p.between(110, 210) * (detail ? 1.1 : 0.8);
      const tall = p.between(from, to) * (1 - p.calm(x + wide / 2) * 0.55);
      shapes.push(...townHouse(p, x, base, wide, tall, near, detail));
      x += wide + (detail ? p.between(0, 6) : 0);
    }
    return shapes;
  };
  const towerX = at(p, { left: 1480, center: 1620, right: 380 });
  const lampPost = (x: number): Shape[] => [
    { d: rect(x - 4, 90, 8, frontH - 90), fill: p.land(1) },
    { d: rect(x - 12, frontH - 40, 24, 40), fill: p.land(1) },
    shape(
      [
        [x - 20, 92],
        [x - 13, 50],
        [x + 13, 50],
        [x + 20, 92],
      ],
      p.lamp,
    ),
    shape(
      [
        [x - 18, 52],
        [x, 26],
        [x + 18, 52],
      ],
      p.land(1),
    ),
    glow(x, 74, p.dark ? 170 : 70, p.lamp, p.dark ? 0.6 : 0.25),
  ];
  const ground = ridge(p, frontH * 0.82, 10, { waves: 1, rough: 0.05 });
  const blossoms = [p.colours.primary, p.paper, p.colours.accent];
  return {
    backdrop: [
      ...paintSky(p, 720),
      ...street(930, 180, 330, 0.2, false),
      { d: rect(towerX - 40, 430, 80, 500), fill: p.land(0.27) },
      shape(
        [
          [towerX - 56, 434],
          [towerX, 270],
          [towerX + 56, 434],
        ],
        p.land(0.36),
      ),
      { d: circle(towerX, 490, 24), fill: p.lamp, opacity: 0.85 },
      mist(p, 700, 300, 0.5),
      ...street(1010, 170, 300, 0.34, false),
      mist(p, 860, 220, 0.4),
    ],
    midground: [
      ...street(midH - 60, 300, 520, 0.62, true),
      { d: rect(0, midH - 62, W, 62), fill: p.land(0.8) },
      { d: rect(0, midH - 62, W, 8), fill: mix(p.land(0.8), p.sun, 0.35) },
    ],
    foreground: [
      ...at(p, { left: [1180, 1700], right: [220, 740], center: [160, 1760] }).flatMap(lampPost),
      ...hill(p, ground, 0.96, frontH),
      ...many(13, (index) => {
        const x = index * 160 + p.between(-30, 30);
        return [
          { d: ellipse(x, frontH * 0.86, 86, 46), fill: p.land(0.94) },
          { d: ellipse(x + 46, frontH * 0.88, 62, 34), fill: mix(p.land(0.94), p.sun, 0.12) },
          ...[-40, -8, 26, 60].map((dx, place) => ({
            d: circle(x + dx, frontH * 0.83 + (place % 2) * 14, 8),
            fill: blossoms[place % 3]!,
          })),
        ];
      }),
      { d: rect(0, frontH * 0.92, W, frontH * 0.08), fill: p.land(1) },
    ],
  };
}

/** A big wheel with lamps and cabins. */
function wheel(p: Paint, cx: number, cy: number, r: number): Shape[] {
  const metal = p.land(0.55);
  const tones = [p.colours.primary, p.paper, p.colours.accent];
  const leg = (side: number) =>
    shape(
      [
        [cx - 7 * side, cy],
        [cx + 7 * side, cy],
        [cx + side * 170 + 10, cy + 420],
        [cx + side * 170 - 14, cy + 420],
      ],
      metal,
    );
  return [
    leg(-1),
    leg(1),
    { d: `${circle(cx, cy, r)}${circle(cx, cy, r - 12)}`, fill: metal, ring: true },
    { d: `${circle(cx, cy, r - 40)}${circle(cx, cy, r - 46)}`, fill: metal, ring: true },
    ...many(14, (index) => {
      const angle = (index / 14) * Math.PI * 2 + 0.2;
      const [x, y] = [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
      const [nx, ny] = [-Math.sin(angle) * 3, Math.cos(angle) * 3];
      return [
        shape(
          [
            [cx + nx, cy + ny],
            [x + nx, y + ny],
            [x - nx, y - ny],
            [cx - nx, cy - ny],
          ],
          metal,
        ),
        glow(x, y, 46, p.lamp, 0.5),
        { d: circle(x, y, 6), fill: p.lamp },
        { d: `M${x - 24} ${y + 14}h48v10a24 26 0 0 1 -48 0Z`, fill: tones[index % 3]! },
        shape(
          [
            [x - 28, y + 14],
            [x, y - 6],
            [x + 28, y + 14],
          ],
          p.land(0.8, tones[(index + 1) % 3]),
        ),
      ];
    }),
    { d: circle(cx, cy, 30), fill: p.colours.primary },
    { d: circle(cx, cy, 14), fill: p.lamp },
  ];
}

/** A string of lamps across the sky. */
function garland(p: Paint, y: number, sag: number, spans: number): Shape[] {
  return many(spans, (span) => {
    const points: Point[] = Array.from({ length: 13 }, (_, index) => ({
      x: (W / spans) * (span + index / 12),
      y: y + Math.sin((index / 12) * Math.PI) * sag,
    }));
    return [
      { d: ribbon(points, 2.5), fill: p.ink, opacity: 0.7 },
      ...points.slice(1, -1).flatMap((point, index) => [
        glow(point.x, point.y + 10, 34, p.lamp, 0.55),
        {
          d: circle(point.x, point.y + 10, 6.5),
          fill: index % 3 === 1 ? mix(p.colours.primary, p.lamp, 0.4) : p.lamp,
        },
      ]),
    ];
  });
}

/** A striped tent with a lit door and a flag. */
function tent(p: Paint, x: number, base: number, wide: number, tall: number): Shape[] {
  const stripes = 8;
  const eave = base - tall * 0.5;
  const along = (part: number, spread: number) => x + wide * spread * (part / stripes - 0.5);
  const scallop = (wide * 1.1) / stripes;
  return [
    ...many(stripes, (index) => {
      const fill =
        index % 2 ? mix(p.paper, p.sky.low, p.dark ? 0.35 : 0.1) : p.land(0.8, p.colours.primary);
      return [
        shape(
          [
            [x, base - tall],
            [along(index + 1, 1.1), eave],
            [along(index, 1.1), eave],
          ],
          fill,
        ),
        shape(
          [
            [along(index, 1), eave + 10],
            [along(index + 1, 1), eave + 10],
            [along(index + 1, 1), base + 20],
            [along(index, 1), base + 20],
          ],
          mix(fill, p.ink, 0.2),
        ),
        {
          d: `M${along(index, 1.1)} ${eave - 2}h${scallop}v12a${scallop / 2} 16 0 0 1 ${-scallop} 0Z`,
          fill,
        },
      ];
    }),
    shape(
      [
        [x - wide * 0.13, base + 20],
        [x, eave + 26],
        [x + wide * 0.13, base + 20],
      ],
      p.lamp,
    ),
    glow(x, base - tall * 0.1, wide * 0.5, p.lamp, 0.4),
    { d: rect(x - 2, base - tall - 46, 4, 50), fill: p.land(0.9) },
    shape(
      [
        [x + 2, base - tall - 46],
        [x + 46, base - tall - 34],
        [x + 2, base - tall - 20],
      ],
      p.colours.accent,
    ),
  ];
}

function fair(p: Paint): Painted {
  const wheelX = at(p, { left: 1400, center: 1560, right: 480 });
  const tones = [p.colours.primary, p.paper, p.colours.accent, p.lamp];
  const far = ridge(p, 800, 100, { waves: 1.5 });
  const square = ridge(p, 960, 30, { waves: 1 });
  const ground = ridge(p, midH - 130, 30, { waves: 1, drop: 0 });
  const near = ridge(p, frontH * 0.8, 20, { waves: 1, drop: 0 });
  const tents = at(p, {
    left: [
      [860, 250, 250],
      [1180, 330, 330],
      [1720, 380, 370],
    ],
    right: [
      [190, 380, 370],
      [740, 330, 330],
      [1060, 250, 250],
    ],
    center: [
      [150, 320, 320],
      [420, 230, 230],
      [1500, 240, 240],
      [1770, 340, 330],
    ],
  }) as [number, number, number][];
  const visitor = (x: number, tall: number, index: number): Shape[] => {
    const y = heightAt(near, x) + 30;
    const coat = p.land(0.98, tones[index % 4]);
    return [
      { d: circle(x, y - tall, tall * 0.2), fill: mix(coat, p.paper, 0.15) },
      {
        d: `M${x - tall * 0.3} ${y + 40}V${y - tall * 0.45}Q${x - tall * 0.3} ${y - tall * 0.78} ${x} ${y - tall * 0.78}Q${x + tall * 0.3} ${y - tall * 0.78} ${x + tall * 0.3} ${y - tall * 0.45}V${y + 40}Z`,
        fill: coat,
      },
      ...(index % 3 === 0
        ? [
            {
              d: ellipse(x + tall * 0.42, y - tall * 1.9, tall * 0.2, tall * 0.26),
              fill: tones[(index + 2) % 3]!,
            },
            { d: rect(x + tall * 0.41, y - tall * 1.64, 2, tall * 0.9), fill: p.ink, opacity: 0.6 },
          ]
        : []),
    ];
  };
  return {
    backdrop: [
      ...paintSky(p, 760),
      ...hill(p, far, 0.22, backH),
      mist(p, 740, 240, 0.35),
      glow(wheelX, 620, 620, p.lamp, 0.28),
      ...wheel(p, wheelX, 560, 300),
      ...garland(p, 70, 90, 4),
      ...garland(p, 40, 150, 3),
      ...hill(p, square, 0.5, backH),
    ],
    midground: [
      ...hill(p, ground, 0.66, midH),
      ...tents.flatMap(([x, wide, tall]) => tent(p, x, heightAt(ground, x) + 60, wide, tall)),
      ...along(p, ground, 10, (x, y) => roundTree(p, x, y + 70, p.between(90, 150), 0.84)),
    ],
    foreground: [
      ...many(19, (index) =>
        visitor(
          index * 104 + p.between(-30, 30),
          p.between(74, 108) * (1 - p.calm(index * 104) * 0.25),
          index,
        ),
      ),
      ...hill(p, near, 1, frontH),
    ],
  };
}

function space(p: Paint): Painted {
  const px = at(p, { left: 1440, center: 1500, right: 460 });
  const [py, r] = [360, 210];
  const first = ridge(p, 300, 120, { waves: 1.3, rough: 0.3 });
  const second = ridge(p, 520, 120, { waves: 1 });
  const front = ridge(p, frontH * 0.6, 70, { waves: 1.1 });
  const base = ridge(p, 880, 150, { waves: 2, rough: 0.5 });
  const dome = (x: number, s: number): Shape[] => {
    const y = heightAt(first, x) + 18;
    return [
      { d: `M${x - s} ${y}A${s} ${s} 0 0 1 ${x + s} ${y}Z`, fill: mix(p.land(0.7), p.lamp, 0.3) },
      {
        d: `M${x - s * 0.7} ${y}A${s * 0.7} ${s * 0.86} 0 0 1 ${x + s * 0.1} ${y - s * 0.86}A${s} ${s} 0 0 0 ${x - s * 0.7} ${y}Z`,
        fill: p.paper,
        opacity: 0.35,
      },
      { d: rect(x - s * 1.1, y - 4, s * 2.2, s * 0.22), fill: p.land(0.9) },
      { d: rect(x - 2, y - s * 1.5, 4, s * 0.55), fill: p.land(0.9) },
      glow(x, y - s * 1.5, 26, p.colours.primary, 0.9),
      glow(x, y - s * 0.3, s * 1.5, p.lamp, 0.4),
    ];
  };
  const crater = (x: number, y: number, s: number, near: number): Shape[] => [
    { d: ellipse(x, y, s, s * 0.28), fill: mix(p.land(near), p.ink, 0.35) },
    { d: ellipse(x, y + s * 0.07, s * 0.84, s * 0.2), fill: mix(p.land(near), p.sun, 0.14) },
  ];
  const crystal = (x: number, y: number, s: number, hue: Hex): Shape[] => {
    const body = withLight(mix(hue, p.paper, 0.2), 0.68);
    const left = [
      [x - s * 0.3, y],
      [x - s * 0.36, y - s * 0.7],
      [x, y - s * 1.2],
    ] as const;
    return [
      shape([...left, [x + s * 0.34, y - s * 0.66], [x + s * 0.28, y]], body),
      shape([...left, [x - s * 0.04, y]], p.paper, 0.3),
      glow(x, y - s * 0.5, s * 1.4, body, 0.35),
    ];
  };
  /** Half of the planet's ring: behind it (-1) or in front (1). */
  const ringHalf = (side: 1 | -1): Shape => {
    const arc = (wide: number, tall: number) =>
      Array.from({ length: 25 }, (_, index) => {
        const angle = (index / 24) * Math.PI * side;
        const [x, y] = [Math.cos(angle) * r * wide, Math.sin(angle) * r * tall];
        return { x: px + x * 0.96 + y * 0.28, y: py + y * 0.96 - x * 0.28 };
      });
    return {
      d: polygon([...arc(1.8, 0.4), ...arc(1.36, 0.26).reverse()]),
      fill: p.lamp,
      opacity: side > 0 ? 0.92 : 0.6,
    };
  };
  const stones = [p.colours.primary, p.colours.accent, p.colours.secondary];
  return {
    backdrop: [
      ...paintSky(p, 820, false),
      glow(W * 0.25, 260, 520, p.colours.primary, 0.3),
      glow(W * 0.78, 520, 620, p.colours.accent, 0.26),
      glow(W * 0.5, 120, 460, p.colours.secondary, 0.35),
      glow(px, py, r * 2.1, p.colours.primary, 0.4),
      ringHalf(-1),
      {
        d: circle(px, py, r),
        fill: {
          type: 'linear',
          y1: py - r,
          y2: py + r,
          stops: [
            { at: 0, color: withLight(p.colours.primary, 0.78) },
            { at: 0.55, color: withLight(mix(p.colours.primary, p.colours.accent, 0.5), 0.58) },
            { at: 1, color: withLight(mix(p.colours.secondary, p.ink, 0.3), 0.36) },
          ],
        },
      },
      ...[-0.45, -0.08, 0.3].map((up) => ({
        d: ellipse(px, py + r * up, r * Math.sqrt(1 - up * up) * 0.99, r * 0.09),
        fill: p.paper,
        opacity: 0.14,
      })),
      ringHalf(1),
      {
        d: circle(px + (p.space === 'right' ? 520 : -640), 250, 46),
        fill: mix(p.land(0.6, p.colours.primary), p.paper, 0.35),
      },
      ...hill(p, base, 0.25, backH),
      mist(p, 800, 260, 0.35),
    ],
    midground: [
      ...hill(p, first, 0.5, midH),
      ...dome(at(p, { left: 1380, center: 1450, right: 520 }), 92),
      ...dome(at(p, { left: 1600, center: 1640, right: 300 }), 60),
      ...hill(p, second, 0.74, midH),
      ...along(p, second, 12, (x, y) =>
        crater(x, y + p.between(70, 170), p.between(50, 110), 0.74),
      ),
    ],
    foreground: [
      ...hill(p, front, 1, frontH),
      ...many(9, (index) => {
        const x = p.between(0, W);
        return crystal(x, heightAt(front, x) + 60, p.between(50, 110), stones[index % 3]!);
      }),
      ...along(p, front, 6, (x, y) => crater(x, y + 150, p.between(70, 120), 1)),
    ],
  };
}

export const painters = { hills, city, sea, forest, mountains, fair, space } as const;
export type Kind = keyof typeof painters;
export const landscapeKinds = Object.keys(painters) as Kind[];
