// Writes the synthetic page drawings (A21) as a test set file, for drawing them on paper and
// photographing them by the program (services/vision/scripts/photo_test_set.py, A22):
//   pnpm --filter @ssb/sketch export-pages --out <file>
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { syntheticPages } from '../src/index.js';

const { values } = parseArgs({ options: { out: { type: 'string' } } });

const text = `${JSON.stringify({ version: 1, shapes: [], pages: syntheticPages() })}\n`;
if (values.out) {
  writeFileSync(resolve(values.out), text);
  console.log(`Wrote ${syntheticPages().length} page drawings to ${values.out}`);
} else {
  process.stdout.write(text);
}
