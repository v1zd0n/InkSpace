import { checkContrast, type ContrastCheck } from '@ssb/a11y';
import { type ColorTokenName, defaultTokens, type DesignTokens } from '@ssb/schema';

export const presetIds = [
  'classic',
  'bold',
  'elegant',
  'night',
  'calm',
  'nature',
  'highContrast',
] as const;
export type PresetId = (typeof presetIds)[number];

/**
 * Ready-made themes. Every text and link colour passes WCAG AA on the background (a test checks
 * it); "high contrast" is for low vision, "calm" for people who tire of strong colours.
 */
export const presets: Readonly<Record<PresetId, DesignTokens>> = {
  classic: defaultTokens,
  highContrast: {
    colors: {
      primary: '#ffff00',
      secondary: '#00ffff',
      background: '#000000',
      text: '#ffffff',
      accent: '#ff9900',
    },
    fonts: { heading: 'noto-sans', body: 'noto-sans' },
    spacing: { unit: 0.3 },
    radii: { sm: 2, md: 4, lg: 8 },
  },
  bold: {
    colors: {
      primary: '#c2352b',
      secondary: '#1e5a46',
      background: '#fffaf3',
      text: '#1d1a17',
      accent: '#8a4b08',
    },
    fonts: { heading: 'montserrat', body: 'noto-sans' },
    spacing: { unit: 0.3 },
    radii: { sm: 6, md: 14, lg: 28 },
  },
  elegant: {
    colors: {
      primary: '#7a2e3b',
      secondary: '#36574a',
      background: '#faf7f2',
      text: '#22201d',
      accent: '#7a4f12',
    },
    fonts: { heading: 'pt-serif', body: 'noto-sans' },
    spacing: { unit: 0.3 },
    radii: { sm: 2, md: 4, lg: 8 },
  },
  night: {
    colors: {
      primary: '#ffb45a',
      secondary: '#7fd1c7',
      background: '#14161c',
      text: '#f2efe9',
      accent: '#ff9b9b',
    },
    fonts: { heading: 'montserrat', body: 'noto-sans' },
    spacing: { unit: 0.3 },
    radii: { sm: 8, md: 14, lg: 24 },
  },
  calm: {
    colors: {
      primary: '#3d6b6b',
      secondary: '#5b5f7a',
      background: '#f7f5f0',
      text: '#2f3437',
      accent: '#8a5a2b',
    },
    fonts: { heading: 'lora', body: 'noto-sans' },
    spacing: { unit: 0.3 },
    radii: { sm: 6, md: 12, lg: 20 },
  },
  nature: {
    colors: {
      primary: '#2f6b3a',
      secondary: '#7a4e1d',
      background: '#fbfaf5',
      text: '#1f2a1f',
      accent: '#9c3d1a',
    },
    fonts: { heading: 'montserrat', body: 'pt-sans' },
    spacing: { unit: 0.25 },
    radii: { sm: 4, md: 8, lg: 16 },
  },
};

/** The preset the tokens are exactly, if any. */
export function matchingPreset(tokens: DesignTokens): PresetId | null {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  return presetIds.find((id) => same(presets[id], tokens)) ?? null;
}

/** Colour pairs people read: text and links on the background, and the primary buttons. */
export const contrastPairs = [
  { id: 'text', foreground: 'text', background: 'background' },
  { id: 'primary', foreground: 'primary', background: 'background' },
  { id: 'secondary', foreground: 'secondary', background: 'background' },
  { id: 'accent', foreground: 'accent', background: 'background' },
  // Primary buttons write the background colour on the primary colour.
  { id: 'button', foreground: 'background', background: 'primary' },
] as const satisfies readonly {
  id: string;
  foreground: ColorTokenName;
  background: ColorTokenName;
}[];

export type ContrastPairId = (typeof contrastPairs)[number]['id'];

export function checkPairs(tokens: DesignTokens): { id: ContrastPairId; check: ContrastCheck }[] {
  return contrastPairs.map(({ id, foreground, background }) => ({
    id,
    check: checkContrast(tokens.colors[foreground], tokens.colors[background]),
  }));
}

/** How readable a pair is, in three steps: AA for any text, large text only, or not readable. */
export function contrastLevel(check: ContrastCheck): 'pass' | 'large' | 'fail' {
  if (check.normalText) return 'pass';
  return check.largeText ? 'large' : 'fail';
}

/** The colour a token is read against, for the contrast check of its colour picker. */
export function contrastPartner(
  tokens: DesignTokens,
  name: ColorTokenName,
): { colour: string; role: 'text' | 'background' } {
  return name === 'background'
    ? { colour: tokens.colors.text, role: 'background' }
    : { colour: tokens.colors.background, role: 'text' };
}

/** Spacing choices: one unit in rem (the spacing scale multiplies it). */
export const spacingOptions = [
  { id: 'compact', unit: 0.2 },
  { id: 'normal', unit: 0.25 },
  { id: 'roomy', unit: 0.3 },
  { id: 'veryRoomy', unit: 0.375 },
] as const;

/** Corner radius choices for small, medium and large parts, in px. */
export const radiusOptions = [
  { id: 'none', radii: { sm: 0, md: 0, lg: 0 } },
  { id: 'soft', radii: { sm: 2, md: 4, lg: 8 } },
  { id: 'normal', radii: { sm: 4, md: 8, lg: 16 } },
  { id: 'round', radii: { sm: 8, md: 16, lg: 24 } },
] as const;
