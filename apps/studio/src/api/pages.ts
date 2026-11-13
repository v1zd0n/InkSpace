import {
  type DesignTokens,
  type Operation,
  type Page,
  pageSchema,
  type SiteOperation,
  type SiteSettings,
  siteSettingsSchema,
  tokensSchema,
} from '@ssb/schema';

import { api, ApiError, type PageSummary, unwrap } from './client';

/** What the editor needs about a site besides the page: settings, tokens, the list of pages. */
export interface SiteData {
  settings: SiteSettings;
  tokens: DesignTokens;
  pages: PageSummary[];
}

/** A site as loaded, with the version that saving site operations needs. */
export interface LoadedSite extends SiteData {
  /** Grows with every saved batch of site operations. */
  version: number;
}

export interface LoadedPage {
  page: Page;
  /** Grows with every saved batch of operations; saving needs the version it started from. */
  version: number;
}

/**
 * Settings, tokens and pages of a project. The API sends tokens and settings as plain JSON, so
 * they are checked with @ssb/schema before the editor uses them.
 */
export async function getSite(projectId: string): Promise<LoadedSite> {
  const data = unwrap(
    await api.GET('/projects/{projectId}/site', { params: { path: { projectId } } }),
  );
  return {
    settings: siteSettingsSchema.parse(data.settings),
    tokens: tokensSchema.parse(data.tokens),
    pages: data.pages,
    version: data.version,
  };
}

/** One page, checked against the page format. */
export async function getPage(projectId: string, pageId: string): Promise<LoadedPage> {
  const data = unwrap(
    await api.GET('/projects/{projectId}/pages/{pageId}', {
      params: { path: { projectId, pageId } },
    }),
  );
  return { page: pageSchema.parse(data.page), version: data.version };
}

/** The page changed on the server since the operations were made (e.g. in another tab). */
export class VersionConflictError extends Error {
  readonly currentVersion: number;

  constructor(currentVersion: number) {
    super(`The page is at version ${currentVersion} on the server`);
    this.name = 'VersionConflictError';
    this.currentVersion = currentVersion;
  }
}

function currentVersionOf(body: unknown): number {
  const value = (body as { currentVersion?: unknown } | undefined)?.currentVersion;
  return typeof value === 'number' ? value : 0;
}

/**
 * Saves a batch of operations made on version `baseVersion`; returns the new version. Throws
 * VersionConflictError when the page changed in the meantime, ApiError for anything else.
 */
export async function saveOperations(
  projectId: string,
  pageId: string,
  baseVersion: number,
  operations: Operation[],
): Promise<number> {
  try {
    const result = await api.POST('/projects/{projectId}/pages/{pageId}/operations', {
      params: { path: { projectId, pageId } },
      body: { baseVersion, operations },
    });
    return unwrap(result).version;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'version_conflict') {
      throw new VersionConflictError(currentVersionOf(error.body));
    }
    throw error;
  }
}

/**
 * Saves a batch of site operations (design tokens) made on site version `baseVersion`; returns
 * the new version. Throws VersionConflictError when the site changed in the meantime.
 */
export async function saveSiteOperations(
  projectId: string,
  baseVersion: number,
  operations: SiteOperation[],
): Promise<number> {
  try {
    const result = await api.POST('/projects/{projectId}/site/operations', {
      params: { path: { projectId } },
      body: { baseVersion, operations },
    });
    return unwrap(result).version;
  } catch (error) {
    if (error instanceof ApiError && error.code === 'version_conflict') {
      throw new VersionConflictError(currentVersionOf(error.body));
    }
    throw error;
  }
}

/**
 * Adds a page to the site (its menu then lists it on every page), new or a copy of `copyOf`; the
 * new page and its version.
 */
export async function createPage(
  projectId: string,
  title: string,
  copyOf?: string,
): Promise<LoadedPage> {
  const data = unwrap(
    await api.POST('/projects/{projectId}/pages', {
      params: { path: { projectId } },
      body: copyOf ? { title, copyOf } : { title },
    }),
  );
  return { page: pageSchema.parse(data.page), version: data.version };
}

/** Renames a page or moves it in the order of the pages; the site's pages as they are now. */
export async function changePage(
  projectId: string,
  pageId: string,
  change: { title?: string; position?: number },
): Promise<PageSummary[]> {
  const data = unwrap(
    await api.PATCH('/projects/{projectId}/pages/{pageId}', {
      params: { path: { projectId, pageId } },
      body: change,
    }),
  );
  return data.pages;
}

/** Deletes a page (not the home page); its link leaves every page's menu. */
export async function deletePage(projectId: string, pageId: string): Promise<void> {
  const { error, response } = await api.DELETE('/projects/{projectId}/pages/{pageId}', {
    params: { path: { projectId, pageId } },
  });
  if (!response.ok) {
    throw new ApiError(
      response.status,
      (error as { code?: string } | undefined)?.code ?? 'unexpected_response',
    );
  }
}
