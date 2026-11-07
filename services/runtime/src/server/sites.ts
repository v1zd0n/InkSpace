import { randomBytes } from 'node:crypto';

import type { SiteModules } from '../modules/types.js';
import type { PageLanguage } from './formPage.js';

/** What the runtime knows about one published site. */
export interface RuntimeSite extends SiteModules {
  /** The public site key in the site's pages and scripts (`site_…`); not a secret. */
  key: string;
  /** The addresses the site is published at, e.g. `https://pekarna.example.bg`; CORS allows only these. */
  origins: string[];
  /** Whether posts must carry a valid Turnstile token. */
  turnstile: boolean;
  /** The language of the pages a plain HTML form gets back (default `bg`). */
  language?: PageLanguage;
}

/** Finds a site by its key; the API keeps the real list, tests use `memorySiteDirectory`. */
export interface SiteDirectory {
  findByKey(key: string): Promise<RuntimeSite | null>;
  findById(siteId: string): Promise<RuntimeSite | null>;
}

/** `site_` + 16 random bytes in base64url: unguessable, safe in a URL. */
export function createSiteKey(): string {
  return `site_${randomBytes(16).toString('base64url')}`;
}

export function isSiteKey(value: string): boolean {
  return /^site_[A-Za-z0-9_-]{22}$/.test(value);
}

export function memorySiteDirectory(sites: RuntimeSite[]): SiteDirectory {
  const byKey = new Map(sites.map((site) => [site.key, site]));
  const byId = new Map(sites.map((site) => [site.siteId, site]));
  return {
    findByKey: async (key) => byKey.get(key) ?? null,
    findById: async (siteId) => byId.get(siteId) ?? null,
  };
}
