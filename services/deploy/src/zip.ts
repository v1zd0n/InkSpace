import { randomUUID } from 'node:crypto';

import { zipSync, type Zippable } from 'fflate';

import { checkFiles, toBytes } from './files.js';
import type { DeployAdapter } from './types.js';

/** "Download as ZIP": the whole site in one file, for people who host it themselves. */
export function zipAdapter(): DeployAdapter {
  return {
    name: 'zip',
    async deploy({ site, files }) {
      checkFiles(files);
      const entries: Zippable = {};
      for (const [path, contents] of files) entries[path] = toBytes(contents);
      const bytes = zipSync(entries, { level: 6 });
      const name = site.replace(/[^\p{L}\p{N}_-]+/gu, '-') || 'site';
      return {
        adapter: 'zip',
        id: randomUUID(),
        url: null,
        fileCount: files.size,
        download: { fileName: `${name}.zip`, bytes },
      };
    },
  };
}
