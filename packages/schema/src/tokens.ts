import { z } from 'zod';

/**
 * Design tokens: the site-wide colours, fonts, spacing and corner radii. Blocks refer to them
 * ("token:primary") instead of raw values, so changing a token changes every block that uses it.
 */
export const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a colour like #1d4ed8');

/** Font ids name an entry of the font list in @ssb/blocks; the pattern keeps them safe in CSS. */
export const fontIdSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

export const colorTokenNames = ['primary', 'secondary', 'background', 'text', 'accent'] as const;
export type ColorTokenName = (typeof colorTokenNames)[number];

export const fontTokenNames = ['heading', 'body'] as const;
export type FontTokenName = (typeof fontTokenNames)[number];

export const radiusTokenNames = ['sm', 'md', 'lg'] as const;
export type RadiusTokenName = (typeof radiusTokenNames)[number];

/** space-1 … space-10 are these multiples of the spacing unit (0.25rem → 0.25rem … 6rem). */
export const spaceScale = [1, 2, 3, 4, 6, 8, 10, 12, 16, 24] as const;
export type SpaceStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

const px = z.number().int().min(0).max(64);

export const tokensSchema = z.strictObject({
  colors: z.strictObject({
    primary: hexColorSchema,
    secondary: hexColorSchema,
    background: hexColorSchema,
    text: hexColorSchema,
    accent: hexColorSchema,
  }),
  fonts: z.strictObject({ heading: fontIdSchema, body: fontIdSchema }),
  /** One spacing unit in rem; space-n = unit × spaceScale[n - 1]. */
  spacing: z.strictObject({ unit: z.number().min(0.125).max(1) }),
  /** Corner radii in px. */
  radii: z.strictObject({ sm: px, md: px, lg: px }),
});
export type DesignTokens = z.infer<typeof tokensSchema>;

/** Readable defaults: every text colour has at least 4.5:1 contrast on the background. */
export const defaultTokens: DesignTokens = {
  colors: {
    primary: '#1d4ed8',
    secondary: '#0f766e',
    background: '#ffffff',
    text: '#1a1d21',
    accent: '#b45309',
  },
  fonts: { heading: 'system-sans', body: 'system-sans' },
  spacing: { unit: 0.25 },
  radii: { sm: 4, md: 8, lg: 16 },
};

/** The CSS value of spacing step `step` (1–10) for a given unit, e.g. "1rem". */
export function spacingValue(unit: number, step: SpaceStep): string {
  const multiple = spaceScale[step - 1] ?? 0;
  return `${Number((unit * multiple).toFixed(4))}rem`;
}

export type TokenRef =
  | { kind: 'color'; name: ColorTokenName }
  | { kind: 'font'; name: FontTokenName }
  | { kind: 'space'; name: `space-${SpaceStep}`; step: SpaceStep }
  | { kind: 'radius'; name: RadiusTokenName };

const tokenPrefix = 'token:';

function isOneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value);
}

/** Reads a reference like "token:primary"; null when the value is not a known token. */
export function parseTokenRef(value: string): TokenRef | null {
  if (!value.startsWith(tokenPrefix)) return null;
  const name = value.slice(tokenPrefix.length);

  if (isOneOf(colorTokenNames, name)) return { kind: 'color', name };
  if (isOneOf(fontTokenNames, name)) return { kind: 'font', name };

  const space = /^space-(\d+)$/.exec(name);
  const step = Number(space?.[1]);
  if (space && Number.isInteger(step) && step >= 1 && step <= 10) {
    return { kind: 'space', name: `space-${step as SpaceStep}`, step: step as SpaceStep };
  }

  const radius = /^radius-(\w+)$/.exec(name)?.[1];
  if (radius && isOneOf(radiusTokenNames, radius)) return { kind: 'radius', name: radius };

  return null;
}

/** The CSS custom property that holds a token, e.g. "token:primary" → "var(--color-primary)". */
export function tokenVar(value: string): string | null {
  const ref = parseTokenRef(value);
  if (!ref) return null;
  switch (ref.kind) {
    case 'color':
      return `var(--color-${ref.name})`;
    case 'font':
      return `var(--font-${ref.name})`;
    case 'space':
      return `var(--${ref.name})`;
    case 'radius':
      return `var(--radius-${ref.name})`;
  }
}

const tokenRefPatterns: Readonly<Record<TokenRef['kind'], RegExp>> = {
  color: new RegExp(`^token:(?:${colorTokenNames.join('|')})$`),
  font: new RegExp(`^token:(?:${fontTokenNames.join('|')})$`),
  space: /^token:space-(?:10|[1-9])$/,
  radius: new RegExp(`^token:radius-(?:${radiusTokenNames.join('|')})$`),
};

/** Zod schema for a reference to one kind of token. A regex, so it also shows in JSON Schema. */
export function tokenRefSchema(kind: TokenRef['kind']) {
  return z.string().regex(tokenRefPatterns[kind], `Use a ${kind} token, e.g. token:…`);
}
