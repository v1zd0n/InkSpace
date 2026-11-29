import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { checkFiles, toBytes } from './files.js';
import { DeployError, type DeployAdapter } from './types.js';

export interface SubdomainOptions {
  /** The folder the web server serves `<name>.<baseDomain>` from: `<root>/<name>/`. */
  root: string;
  /** e.g. `sites.example.bg`; a site named `pekarna` is at `https://pekarna.sites.example.bg/`. */
  baseDomain: string;
  /** `https` (the default) on the real server; `http` for `localhost`, which has no TLS. */
  scheme?: 'https' | 'http';
}

/** The address of a site on our own subdomain, e.g. `https://pekarna.sites.example.bg/`. */
export function subdomainUrl(
  site: string,
  { baseDomain, scheme = 'https' }: Omit<SubdomainOptions, 'root'>,
): string {
  return `${scheme}://${site}.${baseDomain}/`;
}

/** Names our own servers use, so no site can take them. */
const reserved = new Set([
  'www',
  'api',
  'app',
  'studio',
  'admin',
  'mail',
  'static',
  'cdn',
  'forms',
  'status',
  'deploy',
]);

/** One DNS label: lower-case letters, digits and inner hyphens, 1–63 characters. */
export function isValidSubdomain(name: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name) && !reserved.has(name);
}

/**
 * The site on our own subdomain. The files go into a new folder first, which then takes the
 * place of the old one by renaming, so visitors never get half of the old and half of the new.
 */
export function subdomainAdapter({ root, ...address }: SubdomainOptions): DeployAdapter {
  return {
    name: 'subdomain',
    async deploy({ site, files }) {
      if (!isValidSubdomain(site)) {
        throw new DeployError('bad_site_name', `Not a free subdomain name: ${site}`);
      }
      checkFiles(files);
      const id = randomUUID();
      const target = join(root, site);
      const fresh = join(root, `.${site}.${id}.new`);
      const old = join(root, `.${site}.${id}.old`);
      try {
        for (const [path, contents] of files) {
          const file = join(fresh, ...path.split('/'));
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, toBytes(contents));
        }
        await rename(target, old).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
        });
        await rename(fresh, target);
      } finally {
        await rm(fresh, { recursive: true, force: true });
        await rm(old, { recursive: true, force: true });
      }
      return {
        adapter: 'subdomain',
        id,
        url: subdomainUrl(site, address),
        fileCount: files.size,
      };
    },
  };
}
