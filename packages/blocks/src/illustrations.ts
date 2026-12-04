/**
 * Hand-drawn pictures a site can show (the `illustration` block), by a short id. Like the icons,
 * the list is fixed: a site can only name one of these, so a picture never carries markup of its
 * own. Each is drawn on a 320 × 240 sheet from a few kinds of strokes and patches:
 *
 * - `line`, `thin`, `mark`: outlines in the colour of the text (`mark` in the accent colour); they
 *   are drawn in when the picture moves (`pathLength` 1).
 * - `dash`: a dashed trail; it fades in.
 * - `paper`: the colour of the page, so what lies behind does not show through.
 * - `fill`, `accent`, `soft`: patches of the theme's main, accent and second colour, a little
 *   off the outline, as if printed by hand.
 * - `move`: a small part that comes to life (steam rises, stars twinkle, balloons float).
 */

type Paint = 'line' | 'thin' | 'mark' | 'dash' | 'paper' | 'fill' | 'accent' | 'soft';
type Move = 'rise' | 'twinkle' | 'float' | 'sway' | 'pulse';
type Part = readonly [Paint, string] | readonly ['move', Move, readonly Part[]];

const round = (value: number) => Math.round(value * 10) / 10;

/** A circle as a path. */
function ring(cx: number, cy: number, r: number): string {
  return oval(cx, cy, r, r);
}

/** An ellipse as a path. */
function oval(cx: number, cy: number, rx: number, ry: number): string {
  return `M${round(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
}

/** A four-pointed sparkle. */
function star(cx: number, cy: number, r: number): string {
  return (
    `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}` +
    `Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`
  );
}

/** A heart, `s` wide on each side of its middle. */
function heart(cx: number, cy: number, s: number): string {
  const x = (k: number) => round(cx + k * s);
  const y = (k: number) => round(cy + k * s);
  return (
    `M${x(0)} ${y(0.9)}C${x(-1.1)} ${y(0.2)} ${x(-1)} ${y(-0.7)} ${x(-0.45)} ${y(-0.75)}` +
    `C${x(-0.15)} ${y(-0.78)} ${x(0)} ${y(-0.5)} ${x(0)} ${y(-0.35)}` +
    `C${x(0)} ${y(-0.5)} ${x(0.15)} ${y(-0.78)} ${x(0.45)} ${y(-0.75)}` +
    `C${x(1)} ${y(-0.7)} ${x(1.1)} ${y(0.2)} ${x(0)} ${y(0.9)}Z`
  );
}

const illustrationParts = {
  /** An open notebook with a pen and a little sun drawn on its page. */
  notebook: [
    ['fill', 'M64 76Q112 58 166 72Q216 58 272 74L266 198Q216 182 166 196Q112 182 70 198Z'],
    ['soft', ring(214, 146, 14)],
    ['line', 'M160 64Q110 48 56 62L60 188Q110 174 160 190'],
    ['line', 'M160 64Q210 48 264 62L260 188Q210 174 160 190'],
    ['line', 'M160 64L160 190'],
    ['thin', 'M78 90Q110 84 142 90'],
    ['thin', 'M78 110Q110 104 142 110'],
    ['thin', 'M78 130Q104 125 130 130'],
    ['thin', 'M78 150Q100 145 120 150'],
    ['thin', 'M180 88Q210 82 242 88'],
    ['thin', 'M180 106Q206 101 232 106'],
    ['move', 'twinkle', [['mark', ring(212, 144, 12)]]],
    [
      'move',
      'sway',
      [
        ['accent', 'M240 202L288 136L298 144L250 210Z'],
        ['line', 'M226 216L236 196L286 128L298 138L246 206Z'],
        ['thin', 'M236 196L246 206'],
      ],
    ],
    ['move', 'twinkle', [['mark', star(62, 38, 10)]]],
    ['move', 'twinkle', [['mark', star(286, 52, 7)]]],
  ],

  /** A cup of something warm with steam rising from it. */
  coffee: [
    ['fill', 'M104 114L230 114Q226 202 166 204Q108 202 104 114Z'],
    ['accent', heart(160, 152, 14)],
    ['line', 'M96 106L224 106Q220 200 160 202Q100 200 96 106Z'],
    ['line', 'M222 128Q262 124 256 152Q250 176 216 170'],
    ['line', 'M66 212Q160 230 254 212'],
    ['thin', 'M100 106Q160 122 220 106'],
    [
      'move',
      'rise',
      [
        ['thin', 'M132 92Q122 76 134 62Q146 48 136 32'],
        ['thin', 'M160 90Q150 72 162 56Q174 40 162 22'],
        ['thin', 'M188 92Q178 76 190 62Q202 48 192 34'],
      ],
    ],
  ],

  /** A paper plane with the loop of its flight behind it. */
  'paper-plane': [
    ['dash', 'M70 132Q28 148 32 186Q38 220 84 210Q122 200 112 176'],
    [
      'move',
      'float',
      [
        ['fill', 'M78 134L262 78L202 206L156 158Z'],
        ['accent', 'M152 154L150 198L180 174Z'],
        ['line', 'M70 128L262 70L196 200L150 150Z'],
        ['line', 'M262 70L150 150'],
        ['line', 'M150 150L148 196L178 172'],
      ],
    ],
    ['move', 'twinkle', [['mark', star(286, 46, 10)]]],
    ['move', 'twinkle', [['mark', star(250, 30, 6)]]],
  ],

  /** A painter's easel with a little landscape on it and a brush. */
  easel: [
    ['line', 'M112 222L158 34'],
    ['line', 'M208 222L162 34'],
    ['line', 'M160 172L160 226'],
    ['paper', 'M92 60L228 56L232 168L96 172Z'],
    ['fill', 'M100 66L234 62L238 174L104 178Z'],
    ['soft', 'M98 166L100 150Q140 112 170 140Q194 120 228 146L230 164Z'],
    ['line', 'M92 60L228 56L232 168L96 172Z'],
    ['line', 'M84 176L240 170'],
    ['thin', 'M100 150Q140 112 170 140Q194 120 228 146'],
    ['move', 'pulse', [['accent', ring(196, 92, 14)]]],
    [
      'move',
      'sway',
      [
        ['line', 'M246 210L284 136'],
        ['accent', 'M282 140Q290 116 302 104Q302 122 292 144Z'],
        ['thin', 'M282 140Q290 116 302 104Q302 122 292 144Z'],
      ],
    ],
    ['accent', ring(60, 198, 8)],
    ['soft', ring(78, 216, 5)],
  ],

  /** A camera with a flash of light. */
  camera: [
    [
      'fill',
      'M78 98Q78 88 88 88L126 88L140 70L192 70L206 88L244 88Q256 88 256 100L256 186Q256 198 244 198L90 198Q78 198 78 186Z',
    ],
    ['soft', ring(160, 136, 36)],
    [
      'line',
      'M70 92Q70 80 82 80L120 80L134 62L186 62L200 80L238 80Q250 80 250 92L250 178Q250 190 238 190L82 190Q70 190 70 178Z',
    ],
    ['line', ring(160, 136, 38)],
    ['thin', ring(160, 136, 24)],
    ['accent', ring(150, 126, 6)],
    ['thin', 'M212 100L232 100'],
    ['line', 'M88 70L110 70'],
    ['move', 'twinkle', [['mark', star(270, 50, 14)]]],
    ['move', 'twinkle', [['mark', star(296, 82, 7)]]],
  ],

  /** A small shop with a striped awning and a sign. */
  shop: [
    ['fill', 'M84 118L250 118L250 212L84 212Z'],
    ['soft', 'M96 136L156 136L156 180L96 180Z'],
    ['accent', 'M76 74L104 74L96 110L64 110Z'],
    ['accent', 'M132 74L160 74L160 110L128 110Z'],
    ['accent', 'M188 74L216 74L224 110L192 110Z'],
    ['line', 'M76 110L76 206'],
    ['line', 'M244 110L244 206'],
    ['line', 'M40 206L280 206'],
    ['line', 'M64 110L256 110L244 74L76 74Z'],
    [
      'thin',
      'M64 110Q80 126 96 110Q112 126 128 110Q144 126 160 110Q176 126 192 110Q208 126 224 110Q240 126 256 110',
    ],
    ['line', 'M96 136L156 136L156 180L96 180Z'],
    ['thin', 'M126 136L126 180'],
    ['line', 'M178 206L178 142Q178 134 186 134L214 134Q222 134 222 142L222 206'],
    ['thin', ring(212, 172, 3)],
    ['thin', 'M140 64L140 74'],
    ['thin', 'M180 64L180 74'],
    [
      'move',
      'sway',
      [
        ['fill', 'M118 40L202 40L202 64L118 64Z'],
        ['line', 'M118 40L202 40L202 64L118 64Z'],
      ],
    ],
    ['move', 'twinkle', [['mark', star(276, 54, 10)]]],
  ],

  /** A plant growing in a pot. */
  plant: [
    ['soft', 'M70 214Q160 236 250 214Q160 224 70 214Z'],
    ['accent', 'M122 158L210 158L200 220L132 220Z'],
    ['line', 'M116 150L204 150L194 214Q160 222 126 214Z'],
    ['line', 'M108 136L212 136L212 152L108 152Z'],
    [
      'move',
      'sway',
      [
        ['fill', 'M160 118Q124 118 112 90Q144 84 162 110Z'],
        ['fill', 'M166 98Q202 98 218 68Q186 60 166 90Z'],
        ['fill', 'M166 66Q154 42 168 26Q182 44 166 66Z'],
        ['line', 'M160 136Q156 100 162 60'],
        ['line', 'M158 112Q120 112 108 84Q140 78 158 104'],
        ['line', 'M162 92Q198 92 214 62Q182 54 162 84'],
        ['line', 'M162 60Q150 36 164 20Q178 38 162 60'],
      ],
    ],
  ],

  /** Three people side by side, with a heart over them. */
  people: [
    ['paper', 'M72 196Q72 152 106 150Q140 152 140 196Z'],
    ['soft', 'M78 200Q78 158 112 156Q146 158 146 200Z'],
    ['line', 'M72 196Q72 152 106 150Q140 152 140 196'],
    ['soft', ring(112, 124, 18)],
    ['line', ring(106, 118, 18)],
    ['paper', 'M180 196Q180 152 214 150Q248 152 248 196Z'],
    ['accent', 'M186 200Q186 158 220 156Q254 158 254 200Z'],
    ['line', 'M180 196Q180 152 214 150Q248 152 248 196'],
    ['accent', ring(220, 124, 18)],
    ['line', ring(214, 118, 18)],
    ['paper', 'M116 196Q116 138 160 136Q204 138 204 196Z'],
    ['fill', 'M122 200Q122 144 166 142Q210 144 210 200Z'],
    ['line', 'M116 196Q116 138 160 136Q204 138 204 196'],
    ['paper', ring(160, 100, 22)],
    ['fill', ring(166, 106, 22)],
    ['line', ring(160, 100, 22)],
    ['line', 'M52 198L268 198'],
    [
      'move',
      'pulse',
      [
        ['accent', heart(164, 52, 18)],
        ['line', heart(160, 48, 18)],
      ],
    ],
    ['move', 'twinkle', [['mark', star(96, 64, 9)]]],
    ['move', 'twinkle', [['mark', star(230, 58, 7)]]],
  ],

  /** A calendar page with one day circled. */
  calendar: [
    ['fill', 'M72 64L248 64L248 98L72 98Z'],
    ['soft', 'M80 72L254 72L254 214L80 214Z'],
    [
      'line',
      'M80 64L240 64Q248 64 248 72L248 200Q248 208 240 208L80 208Q72 208 72 200L72 72Q72 64 80 64Z',
    ],
    ['line', 'M72 98L248 98'],
    ['line', 'M112 50L112 76'],
    ['line', 'M208 50L208 76'],
    ['thin', 'M96 124L104 124M126 124L134 124M156 124L164 124M186 124L194 124M216 124L224 124'],
    ['thin', 'M96 152L104 152M126 152L134 152M156 152L164 152M216 152L224 152'],
    ['thin', 'M96 180L104 180M126 180L134 180M156 180L164 180M186 180L194 180'],
    ['accent', ring(190, 152, 8)],
    ['mark', 'M170 144Q174 128 196 132Q216 138 210 160Q202 176 182 170Q164 162 178 138'],
    ['move', 'twinkle', [['mark', star(270, 48, 12)]]],
  ],

  /** Balloons on strings and confetti in the air. */
  balloons: [
    ['thin', 'M120 132Q110 172 140 216'],
    ['thin', 'M176 114Q190 162 152 216'],
    ['thin', 'M226 142Q238 182 166 216'],
    [
      'move',
      'float',
      [
        ['fill', oval(126, 96, 34, 42)],
        ['accent', oval(182, 76, 36, 44)],
        ['soft', oval(232, 110, 30, 38)],
        ['line', oval(120, 90, 34, 42)],
        ['line', oval(176, 70, 36, 44)],
        ['line', oval(226, 104, 30, 38)],
        ['thin', 'M114 132L120 132L126 132L120 138Z'],
        ['thin', 'M170 114L176 114L182 114L176 120Z'],
        ['thin', 'M220 142L226 142L232 142L226 148Z'],
        ['thin', 'M100 72Q104 60 116 56'],
        ['thin', 'M158 50Q162 38 174 34'],
      ],
    ],
    [
      'move',
      'twinkle',
      [
        ['accent', 'M52 54L64 50L68 60L56 64Z'],
        ['fill', 'M270 44L280 38L286 48L276 54Z'],
        ['mark', 'M60 150L74 140'],
        ['mark', 'M276 176L290 186'],
      ],
    ],
    ['move', 'twinkle', [['mark', star(284, 120, 8)]]],
    ['move', 'twinkle', [['mark', star(44, 112, 7)]]],
  ],

  /** A microphone with sound around it and a few notes. */
  microphone: [
    ['fill', 'M142 66Q142 42 166 42Q190 42 190 66L190 118Q190 142 166 142Q142 142 142 118Z'],
    ['line', 'M136 60Q136 36 160 36Q184 36 184 60L184 112Q184 136 160 136Q136 136 136 112Z'],
    ['thin', 'M140 70L180 70M138 88L182 88M138 106L182 106'],
    ['line', 'M120 104Q120 156 160 156Q200 156 200 104'],
    ['line', 'M160 156L160 198'],
    ['line', 'M128 202L192 202'],
    [
      'move',
      'pulse',
      [
        ['mark', 'M104 76Q92 92 104 108'],
        ['mark', 'M84 64Q64 92 84 120'],
        ['mark', 'M216 76Q228 92 216 108'],
        ['mark', 'M236 64Q256 92 236 120'],
      ],
    ],
    [
      'move',
      'float',
      [
        ['accent', ring(258, 160, 7)],
        ['accent', ring(282, 152, 7)],
        ['line', 'M264 160L264 128L288 120L288 152'],
        ['accent', ring(54, 176, 7)],
        ['line', 'M60 176L60 148'],
      ],
    ],
  ],

  /** An open envelope with a letter and a heart. */
  envelope: [
    ['line', 'M70 102L160 46L250 102'],
    [
      'move',
      'float',
      [
        ['paper', 'M96 128L96 62L224 62L224 128Z'],
        ['soft', 'M102 68L230 68L230 140L102 140Z'],
        ['line', 'M96 128L96 62L224 62L224 128'],
        ['thin', 'M116 82L204 82'],
        ['thin', 'M116 98L188 98'],
        ['accent', heart(160, 116, 10)],
      ],
    ],
    ['fill', 'M76 108L166 168L256 108L256 212L76 212Z'],
    ['line', 'M70 102L160 162L250 102L250 206L70 206Z'],
    ['thin', 'M70 206L146 150'],
    ['thin', 'M250 206L174 150'],
    ['move', 'twinkle', [['mark', star(270, 54, 10)]]],
    ['move', 'twinkle', [['mark', star(52, 70, 7)]]],
  ],

  /** A curly hand-drawn arrow that points down and to the right. */
  arrow: [
    ['mark', 'M40 70Q100 24 150 74Q188 112 160 132Q132 144 140 104Q156 58 262 150'],
    ['mark', 'M228 152L262 152L254 120'],
  ],

  /** A few sparkles. */
  sparkles: [
    [
      'move',
      'twinkle',
      [
        ['accent', star(118, 116, 44)],
        ['line', star(112, 110, 44)],
      ],
    ],
    [
      'move',
      'twinkle',
      [
        ['fill', star(212, 74, 24)],
        ['line', star(208, 70, 24)],
      ],
    ],
    [
      'move',
      'twinkle',
      [
        ['soft', star(224, 172, 18)],
        ['line', star(220, 168, 18)],
      ],
    ],
  ],
} as const satisfies Record<string, readonly Part[]>;

export type IllustrationId = keyof typeof illustrationParts;
export const illustrationIds = Object.keys(illustrationParts) as [
  IllustrationId,
  ...IllustrationId[],
];

const drawn: ReadonlySet<Paint> = new Set(['line', 'thin', 'mark']);

/** The SVG elements of some parts; `order` counts the drawn strokes, for their delays. */
function partsSvg(parts: readonly Part[], order: { next: number }): string {
  return parts
    .map((part) => {
      if (part[0] === 'move') {
        const [, move, inner] = part;
        return `<g class="t-art__move t-art__move--${move}">${partsSvg(inner, order)}</g>`;
      }
      const [paint, d] = part;
      const extra = drawn.has(paint)
        ? ` pathLength="1" style="--d:${order.next++}"`
        : paint === 'dash'
          ? ' pathLength="100"'
          : '';
      return `<path class="t-art__${paint}" d="${d}"${extra}/>`;
    })
    .join('');
}

/**
 * A picture as inline SVG. `label` is its name for screen readers; without one it is hidden
 * from them (decoration). The data is fixed, so only the label needs escaping (by the caller).
 */
export function illustrationSvg(id: IllustrationId, label?: string): string {
  const name = label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"';
  const parts = partsSvg(illustrationParts[id] as readonly Part[], { next: 0 });
  return `<svg class="t-art" viewBox="0 0 320 240"${name} focusable="false">${parts}</svg>`;
}
