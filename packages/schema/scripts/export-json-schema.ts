// Writes the JSON Schema of the page format to dist/ (run by `pnpm --filter @ssb/schema build`).
import { mkdirSync, writeFileSync } from 'node:fs';

import { buildJsonSchemas } from '../src/jsonSchema.js';

const outDir = new URL('../dist/', import.meta.url);
mkdirSync(outDir, { recursive: true });

for (const [name, schema] of Object.entries(buildJsonSchemas())) {
  const file = new URL(`${name}.schema.json`, outDir);
  writeFileSync(file, `${JSON.stringify(schema, null, 2)}\n`);
  console.log(`wrote dist/${name}.schema.json`);
}
