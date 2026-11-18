import {
  type Block,
  blockIdPattern,
  type Breakpoint,
  breakpoints,
  type DesignTokens,
  mediaQueries,
  type Page,
  spaceScale,
  type SpaceStep,
  spacingValue,
  type StyleDecl,
  styleSchema,
  tokensSchema,
  tokenVar,
  walk,
} from '@ssb/schema';

import { fontById, headingWeight } from './fonts.js';
import type { BlockRegistry } from './registry.js';

/** Font sizes of the fontSize style values. */
export const textSizes = {
  sm: '0.875rem',
  md: '1rem',
  lg: '1.25rem',
  xl: '1.5rem',
  '2xl': '2rem',
  '3xl': '2.5rem',
} as const;

/** Widths of the maxWidth style values. */
export const maxWidthValues = {
  narrow: '40rem',
  medium: '60rem',
  wide: '75rem',
  full: 'none',
} as const;

/** CSS class of a block type and of one block. */
export const typeClass = (type: string) => `t-${type}`;
export const blockClass = (id: string) => `b-${id}`;

const indent = (lines: string[]) => lines.map((line) => `  ${line}`).join('\n');

/** The design tokens as CSS custom properties on :root. Throws for tokens that are not valid. */
export function tokenCss(input: DesignTokens): string {
  const tokens = tokensSchema.parse(input);
  const steps = spaceScale.map((_, index) => (index + 1) as SpaceStep);
  return `:root {\n${indent([
    ...Object.entries(tokens.colors).map(([name, value]) => `--color-${name}: ${value};`),
    `--font-heading: ${fontById(tokens.fonts.heading).family};`,
    `--font-body: ${fontById(tokens.fonts.body).family};`,
    `--font-heading-weight: ${headingWeight(tokens.fonts.heading)};`,
    ...steps.map((step) => `--space-${step}: ${spacingValue(tokens.spacing.unit, step)};`),
    ...Object.entries(tokens.radii).map(([name, value]) => `--radius-${name}: ${value}px;`),
    ...Object.entries(textSizes).map(([name, value]) => `--text-${name}: ${value};`),
  ])}\n}`;
}

/**
 * Page-wide styles of every published site: readable defaults, focus, skip link, reduced motion.
 * Element defaults sit inside :where() like the block type styles, so they never beat them
 * (a plain `a { color }` would paint a primary button's text in the button's own colour).
 */
export const baseCss = `*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; font-family: var(--font-body); font-size: var(--text-md); line-height: 1.6; color: var(--color-text); background: var(--color-background); }
:where(h1, h2, h3, h4, h5, h6) { font-family: var(--font-heading); font-weight: var(--font-heading-weight, 700); line-height: 1.2; margin: 0 0 var(--space-3); }
:where(p) { margin: 0 0 var(--space-3); }
:where(img) { display: block; max-width: 100%; height: auto; }
:where(a) { color: var(--color-primary); }
:focus-visible { outline: 3px solid var(--color-primary); outline-offset: 2px; }
.skip-link { position: absolute; top: var(--space-2); left: var(--space-2); z-index: 10; padding: var(--space-2) var(--space-4); color: var(--color-text); background: var(--color-background); border: 2px solid var(--color-text); transform: translateY(-200%); }
.skip-link:focus { transform: none; }
.visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; } }`;

const colorValue = (value: string) => tokenVar(value) ?? value;
const tokenValue = (value: string) => tokenVar(value) ?? 'initial';

/** CSS declarations of one style object (without `hidden`, which needs media ranges). */
export function styleDeclarations(decl: StyleDecl): string[] {
  const css: string[] = [];
  if (decl.color) css.push(`color: ${colorValue(decl.color)}`);
  if (decl.backgroundColor) css.push(`background-color: ${colorValue(decl.backgroundColor)}`);
  if (decl.fontFamily) css.push(`font-family: ${tokenValue(decl.fontFamily)}`);
  if (decl.fontSize) css.push(`font-size: var(--text-${decl.fontSize})`);
  if (decl.fontWeight) css.push(`font-weight: ${decl.fontWeight === 'bold' ? 700 : 400}`);
  if (decl.textAlign) css.push(`text-align: ${decl.textAlign}`);
  if (decl.padding) css.push(`padding: ${tokenValue(decl.padding)}`);
  if (decl.paddingBlock) css.push(`padding-block: ${tokenValue(decl.paddingBlock)}`);
  if (decl.paddingInline) css.push(`padding-inline: ${tokenValue(decl.paddingInline)}`);
  if (decl.gap) css.push(`gap: ${tokenValue(decl.gap)}`);
  if (decl.borderRadius) css.push(`border-radius: ${tokenValue(decl.borderRadius)}`);
  if (decl.maxWidth) css.push(`max-width: ${maxWidthValues[decl.maxWidth]}`, 'margin-inline: auto');
  if (decl.span) css.push(`grid-column: span ${decl.span}`);
  return css;
}

const maxWidthOf = (query: string) => Number(/max-width:\s*(\d+)px/.exec(query)?.[1]);
const tabletMax = maxWidthOf(mediaQueries.tablet);
const mobileMax = maxWidthOf(mediaQueries.mobile);

/** Media ranges that do not overlap, for values that must not be inherited by smaller screens. */
const exclusiveRanges: Readonly<Record<Breakpoint, string>> = {
  base: `(min-width: ${tabletMax + 1}px)`,
  tablet: `(min-width: ${mobileMax + 1}px) and (max-width: ${tabletMax}px)`,
  mobile: `(max-width: ${mobileMax}px)`,
};

/**
 * Column spans are the one exception to inheritance: desktop spans also apply to tablets, but
 * phones stack columns (one under the other) unless a phone span is set.
 */
const spanRanges: Readonly<Record<Breakpoint, string>> = {
  base: `(min-width: ${mobileMax + 1}px)`,
  tablet: exclusiveRanges.tablet,
  mobile: exclusiveRanges.mobile,
};

const rule = (id: string, declarations: string[]) =>
  `.${blockClass(id)} { ${declarations.join('; ')}; }`;

export interface CssOptions {
  tokens: DesignTokens;
  registry: BlockRegistry;
}

/**
 * The whole stylesheet of a page: tokens, base styles, the styles of every block type and the
 * styles of each block per breakpoint. The live preview and the published site both use it, so
 * the editor shows exactly what gets published. Style values that are not allowed are skipped.
 */
export function generateCss(page: Page, { tokens, registry }: CssOptions): string {
  const rules: Record<Breakpoint, string[]> = { base: [], tablet: [], mobile: [] };
  const spans: Record<Breakpoint, string[]> = { base: [], tablet: [], mobile: [] };
  const hidden: Record<Breakpoint, string[]> = { base: [], tablet: [], mobile: [] };

  walk(page.root, (block: Block) => {
    // Ids end up in CSS selectors, so blocks with unsafe ids get no styles at all.
    if (!blockIdPattern.test(block.id)) return;
    const parsed = styleSchema.safeParse(block.style);
    if (!parsed.success) return;
    let hiddenHere = false;
    for (const breakpoint of breakpoints) {
      const declared: StyleDecl = parsed.data[breakpoint] ?? {};
      const { span, ...decl } = declared;
      const declarations = styleDeclarations(decl);
      if (declarations.length) rules[breakpoint].push(rule(block.id, declarations));
      if (span) spans[breakpoint].push(rule(block.id, [`grid-column: span ${span}`]));
      // hidden is inherited by smaller screens unless they set it again.
      hiddenHere = decl.hidden ?? hiddenHere;
      if (hiddenHere) hidden[breakpoint].push(`.${blockClass(block.id)} { display: none; }`);
    }
  });

  const typeCss = registry
    .all()
    .map((definition) => definition.css?.trim())
    .filter((css): css is string => Boolean(css));

  const media = (query: string, lines: string[]) =>
    lines.length ? [`@media ${query} {\n${indent(lines)}\n}`] : [];

  return [
    tokenCss(tokens),
    baseCss,
    ...typeCss,
    ...rules.base,
    ...media(mediaQueries.tablet, rules.tablet),
    ...media(mediaQueries.mobile, rules.mobile),
    ...breakpoints.flatMap((breakpoint) => media(spanRanges[breakpoint], spans[breakpoint])),
    ...breakpoints.flatMap((breakpoint) => media(exclusiveRanges[breakpoint], hidden[breakpoint])),
  ].join('\n');
}
