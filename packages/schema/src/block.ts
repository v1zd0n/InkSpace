import { z } from 'zod';

import { type Style, styleSchema } from './style.js';

/** Block ids are used as HTML ids and in CSS class names, so they are kept simple. */
export const blockIdPattern = /^[a-z][a-z0-9-]{0,63}$/;
export const blockIdSchema = z
  .string()
  .regex(blockIdPattern, 'Lowercase letters, digits and dashes, starting with a letter');

export const blockTypeSchema = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);

export const blockSources = ['user', 'sketch', 'wizard', 'template', 'ai'] as const;

/** Editor-only information about a block. Visitors of the published site never see it. */
export const blockMetaSchema = z.strictObject({
  /** Name shown in the layers tree; people can rename it. */
  name: z.string().min(1).max(80).optional(),
  /** How sure the sketch recognizer was about the block type, from 0 to 1. */
  confidence: z.number().min(0).max(1).optional(),
  /** Other block types the recognizer considered, best first. */
  alternatives: z.array(blockTypeSchema).max(3).optional(),
  /** Where the block came from. */
  source: z.enum(blockSources).optional(),
});
export type BlockMeta = z.infer<typeof blockMetaSchema>;

/** One node of the page tree. `props` belong to the block type (see @ssb/blocks). */
export interface Block {
  id: string;
  type: string;
  props: Record<string, unknown>;
  style: Style;
  children: Block[];
  meta?: BlockMeta | undefined;
}

export const blockSchema: z.ZodType<Block> = z.strictObject({
  id: blockIdSchema,
  type: blockTypeSchema,
  props: z.record(z.string(), z.unknown()),
  style: styleSchema,
  get children() {
    return z.array(blockSchema);
  },
  meta: blockMetaSchema.optional(),
});

interface WebCrypto {
  getRandomValues<T extends Uint8Array>(array: T): T;
}

const idAlphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** A new random block id such as "bk3x9q0z2mw1" (a letter and 11 random characters). */
export function createBlockId(): string {
  // Web Crypto exists in browsers and in Node 20+; the lib settings of this package do not type it.
  const { crypto } = globalThis as unknown as { crypto: WebCrypto };
  const bytes = crypto.getRandomValues(new Uint8Array(11));
  return `b${Array.from(bytes, (byte) => idAlphabet.charAt(byte % idAlphabet.length)).join('')}`;
}

export interface BlockInit {
  id?: string;
  props?: Record<string, unknown>;
  style?: Style;
  children?: Block[];
  meta?: BlockMeta;
}

/** Builds a block, filling in a new id and empty props, style and children. */
export function createBlock(type: string, init: BlockInit = {}): Block {
  const block: Block = {
    id: init.id ?? createBlockId(),
    type,
    props: init.props ?? {},
    style: init.style ?? {},
    children: init.children ?? [],
  };
  if (init.meta) block.meta = init.meta;
  return block;
}
