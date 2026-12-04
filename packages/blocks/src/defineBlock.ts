import type { Block, Page, Style, StyleProperty } from '@ssb/schema';
import type { z } from 'zod';

import type { SiteStrings } from './strings.js';

/** A block whose props have been checked against its definition (with defaults filled in). */
export type TypedBlock<Props> = Omit<Block, 'props'> & { props: Props };

/** What a block's render function can use. */
export interface RenderContext {
  /** "editor" adds data-block-id attributes for the live preview; "publish" does not. */
  readonly mode: 'editor' | 'publish';
  /** Built-in texts of the published site, in the site's language. */
  readonly strings: SiteStrings;
  /** Escapes user text for HTML text and attribute values. */
  esc(text: string): string;
  /** Safe link or image URL, or null when the URL is not allowed (e.g. javascript:). */
  url(value: string): string | null;
  /** The class attribute value of a block: its type class, its own class and any extras. */
  cls(block: Block, ...extra: string[]): string;
  /** Extra attributes of a block's root element (data-block-id in the editor), with a leading space. */
  attrs(block: Block): string;
  /** HTML of all children of a block. */
  children(block: Block): string;
  /** HTML of one block. */
  render(block: Block): string;
}

export type A11ySeverity = 'error' | 'warning';

/** A problem an accessibility rule found. The studio and the compiler explain it in words. */
export interface A11yIssue {
  ruleId: string;
  blockId: string;
  severity: A11ySeverity;
  params?: Readonly<Record<string, string | number>>;
}

export interface A11yContext {
  readonly page: Page;
  /** Level of the last heading before this block in reading order; null if there was none. */
  readonly previousHeadingLevel: number | null;
  /** Levels of all headings on the page, in reading order. */
  readonly headingLevels: readonly number[];
}

export interface A11yRule<Props> {
  /** Stable id; also the key of the rule's message (see a11yMessages). */
  readonly id: string;
  check(
    block: TypedBlock<Props>,
    context: A11yContext,
  ): Omit<A11yIssue, 'ruleId' | 'blockId'> | null;
}

export type SketchShape =
  | 'rectangle'
  | 'circle'
  | 'line'
  | 'thick-line'
  | 'underline'
  | 'x'
  | 'zigzag'
  | 'triangle'
  | 'checkmark'
  | 'hamburger';

/** How people draw a block on paper; the meaning rules (A13) turn shapes into blocks with it. */
export interface SketchSignature {
  readonly shape: SketchShape;
  /** A shape drawn inside this one, e.g. an X inside a rectangle for an image. */
  readonly contains?: SketchShape;
  readonly aspect?: 'wide' | 'tall' | 'square';
  readonly size?: 'small' | 'large';
  readonly position?: 'top' | 'bottom';
  readonly fullWidth?: boolean;
  /** How strongly the drawing suggests this block, from 0 to 1. */
  readonly score: number;
}

export interface PropLabel {
  readonly label: string;
  readonly help?: string;
  /** Names of the values of an enum prop. */
  readonly options?: Readonly<Record<string, string>>;
}

export interface BlockLabels {
  /** Name of the block type, e.g. "Заглавие". */
  readonly name: string;
  /** One sentence for the block library. */
  readonly description: string;
  /** Label, help and option names of each prop, by the prop's .describe() key. */
  readonly props: Readonly<Record<string, PropLabel>>;
}

export type BlockCategory = 'structure' | 'layout' | 'content';

export interface BlockDefinition<Props extends Record<string, unknown> = Record<string, unknown>> {
  readonly type: string;
  readonly category: BlockCategory;
  /** Zod schema of the props. Each field has .describe('<key>') naming its label in `labels`. */
  readonly props: z.ZodObject<z.ZodRawShape>;
  /** Props of a new block of this type. */
  readonly defaults: Props;
  /** Style of a new block of this type, e.g. the width of a new column. */
  readonly defaultStyle?: Style;
  /** Style properties people can change on this block type (the editor shows only these). */
  readonly styles: readonly StyleProperty[];
  /** Block types allowed inside this block; "@content" means every block of category content. */
  readonly allowedChildren: readonly string[];
  /** Semantic HTML of the block. User text must go through ctx.esc, URLs through ctx.url. */
  render(block: TypedBlock<Props>, ctx: RenderContext): string;
  /**
   * CSS shared by all blocks of this type. Wrap every selector in :where(.t-<type> …): with zero
   * specificity, the styles people set on one block (.b-<id>) always win.
   */
  readonly css?: string;
  /** Heading level the block adds to the page outline, if it is a heading. */
  headingLevel?(props: Props): number | undefined;
  /**
   * Fonts the block needs beyond the theme's two (ids from `fonts`), e.g. the handwriting of a
   * heading's accent word. `siteFontIds` collects them, so a site loads them only when used.
   */
  fonts?(block: TypedBlock<Props>): readonly string[];
  readonly a11y: readonly A11yRule<Props>[];
  readonly sketch: readonly SketchSignature[];
  /** English documentation for developers and the AI assistant. */
  readonly docs: {
    readonly purpose: string;
    readonly whenToUse: string;
    readonly example: Partial<Props>;
  };
  /** Texts for the studio. */
  readonly labels: { readonly bg: BlockLabels; readonly en: BlockLabels };
}

export type AnyBlockDefinition = BlockDefinition<Record<string, unknown>>;

/**
 * Declares a block type. Each file in src/blocks/ default-exports one definition; the registry
 * picks them up automatically, so adding a block never means editing a shared list.
 */
export function defineBlock<Schema extends z.ZodObject<z.ZodRawShape>>(
  definition: Omit<BlockDefinition<z.infer<Schema>>, 'props'> & { props: Schema },
): AnyBlockDefinition {
  return definition as unknown as AnyBlockDefinition;
}
