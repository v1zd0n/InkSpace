import { z } from 'zod';

import { blockSchema } from './block.js';
import { operationSchema } from './operations.js';
import { pageSchema, siteSchema } from './page.js';
import { siteOperationSchema } from './siteOperations.js';
import { styleSchema } from './style.js';
import { tokensSchema } from './tokens.js';

// Names for the shared parts, so the JSON Schema says "#/$defs/Block" instead of "__schema0".
// A local registry, not Zod's global one: that one refuses an id twice when a module reloads.
const names = z.registry<{ id: string }>();
names.add(blockSchema, { id: 'Block' });
names.add(styleSchema, { id: 'Style' });

/**
 * JSON Schema (draft 2020-12) of the main formats. The AI tools use it to produce valid pages
 * and operations; `pnpm --filter @ssb/schema build` writes it to dist/.
 */
export function buildJsonSchemas() {
  const options = { target: 'draft-2020-12', unrepresentable: 'any', metadata: names } as const;
  return {
    page: z.toJSONSchema(pageSchema, options),
    site: z.toJSONSchema(siteSchema, options),
    operation: z.toJSONSchema(operationSchema, options),
    siteOperation: z.toJSONSchema(siteOperationSchema, options),
    tokens: z.toJSONSchema(tokensSchema, options),
  };
}
