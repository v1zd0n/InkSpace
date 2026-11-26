import { registry } from '@ssb/blocks';
import {
  applyOps,
  applySiteOps,
  createPage,
  defaultTokens,
  type DesignTokens,
  type Operation,
  OperationError,
  type Page,
  type SiteOperation,
  type SiteSettings,
  validate,
} from '@ssb/schema';
import {
  copyOfPage,
  maxTitleLength,
  menuOperations,
  movedPages,
  newPage,
  type PageEntry,
  pageSlug,
  projectPreview,
  retitledPage,
} from '@ssb/pages';
import { fixtures } from '@ssb/schema/fixtures';

import type { PageSummary, Project, PublishResult, SiteCheck, User } from '../api/client';
import { readToken } from '../supabase/token';
import { type KeyValueStorage, readStorage, writeStorage } from '../utils/storage';
import { type BlogData, type BlogDb, blogMethods, demoBlogPosts } from './blog';
import { mockSiteCheck } from './siteCheck';
import { demoAccount, demoUserId } from './demoAccount';
import { emptyManageData, type ManageData, type ManageDb, manageMethods } from './manage';
import { snapshotSchema } from '../../../../services/api/src/workspace/contracts';
import { replaceOperations } from '@ssb/sketch';
import type { z } from 'zod';

/** A stand-in address; in `pnpm dev`, "Публикувай" builds a real site instead (vite.config.ts). */
const demoSiteUrl = (id: string) => `https://${id}.example`;

/**
 * In-memory stand-in for services/api, used by the MSW handlers in development and tests
 * until the real API exists. Development only: the real API stores password hashes.
 */
interface StoredUser extends User {
  password: string;
}

interface StoredPage {
  page: Page;
  version: number;
}

/** What the API works out for each project as it lists it. */
type ListedFields = 'favourite' | 'archived' | 'pageCount' | 'preview';

interface StoredProject extends Omit<Project, ListedFields> {
  ownerId: string;
  /** The owner's own marks in "Моите проекти" (missing in older saved data). */
  favourite?: boolean;
  archivedAt?: string | null;
  settings: SiteSettings;
  tokens: DesignTokens;
  /** Grows with every saved batch of site operations (design tokens). */
  siteVersion: number;
  pages: StoredPage[];
  /** Where form messages go (missing in data saved before forms existed). */
  forms?: { recipient: string | null };
  /** The published site's own icon, a picture under /media; missing or null: made from the name. */
  icon?: string | null;
  /** A template ("Моите шаблони"), not a site: kept apart from the projects. */
  isTemplate?: boolean;
  /** The last check of the publication online; a new publication starts unchecked. */
  siteCheck?: SiteCheck | null;
  /** The Management tab's data (A17); filled in on first use. */
  manage?: ManageData;
  /** The blog's posts and pictures (A25); filled in on first use. */
  blog?: BlogData;
}

/** Bumped whenever the shape changes, so data saved by an older studio is replaced. */
const formatVersion = 4;

/** A report sent with the form of the accessibility statement (`POST /feedback`). */
export interface StoredFeedback {
  id: string;
  receivedAt: string;
  kind: 'accessibility';
  message: string;
  page: string | null;
  assistiveTech: string | null;
  email: string | null;
}

interface MockData {
  formatVersion: number;
  users: StoredUser[];
  projects: StoredProject[];
  sessionUserId: string | null;
  /** Older saved data has none yet. */
  feedback?: StoredFeedback[];
}

export { demoAccount, demoUserId } from './demoAccount';

const storageKey = 'ssb.mock-api';

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function demoProject(
  id: string,
  name: string,
  page: Page,
  dates: Pick<Project, 'createdAt' | 'updatedAt' | 'publishedAt'>,
): StoredProject {
  return {
    id,
    ownerId: demoUserId,
    name,
    ...dates,
    homePageId: page.id,
    url: dates.publishedAt ? demoSiteUrl(id) : null,
    settings: { name, language: 'bg' },
    tokens: copy(defaultTokens),
    siteVersion: 1,
    pages: [{ page: copy(page), version: 1 }],
  };
}

/** The demo blog has been published three times and has a second person on its team. */
function demoBlogManagement(): ManageData {
  const url = 'https://demo-blog.example';
  return {
    ...emptyManageData(),
    publications: [
      { id: 'pub-3', publishedAt: '2026-10-08T12:35:00.000Z', url },
      { id: 'pub-2', publishedAt: '2026-09-20T12:10:00.000Z', url },
      { id: 'pub-1', publishedAt: '2026-09-02T12:00:00.000Z', url },
    ],
    currentPublication: 'pub-3',
    members: [{ id: 'user-ivan', name: 'Иван Петров', email: 'ivan@primer.bg', role: 'editor' }],
  };
}

// Dates are around midday UTC, so they show the same day in every time zone.
function seed(): MockData {
  return {
    formatVersion,
    users: [{ id: demoUserId, ...demoAccount }],
    projects: [
      {
        ...demoProject('demo-blog', 'Моят блог', fixtures.blogHome, {
          createdAt: '2026-09-01T12:00:00.000Z',
          updatedAt: '2026-10-08T12:30:00.000Z',
          publishedAt: '2026-10-08T12:35:00.000Z',
        }),
        manage: demoBlogManagement(),
        blog: demoBlogPosts(),
      },
      demoProject('demo-bakery', 'Пекарна „Слънце“', fixtures.smallBusiness, {
        createdAt: '2026-09-15T12:00:00.000Z',
        updatedAt: '2026-10-05T12:00:00.000Z',
        publishedAt: null,
      }),
      demoProject('demo-portfolio', 'Портфолио на Иван', fixtures.portfolio, {
        createdAt: '2026-10-01T12:00:00.000Z',
        updatedAt: '2026-10-02T12:00:00.000Z',
        publishedAt: null,
      }),
    ],
    sessionUserId: null,
  };
}

function isMockData(value: unknown): value is MockData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<MockData>;
  return (
    data.formatVersion === formatVersion &&
    Array.isArray(data.users) &&
    Array.isArray(data.projects) &&
    'sessionUserId' in data
  );
}

function load(storage: KeyValueStorage | null): MockData | null {
  const saved = readStorage(storage, storageKey);
  if (!saved) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    return isMockData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function publicUser({ id, email, name }: StoredUser): User {
  return { id, email, name };
}

/** A template as the API lists it. */
export interface MockTemplate {
  id: string;
  name: string;
  pageCount: number;
  createdAt: string;
}

function templateOf(project: StoredProject): MockTemplate {
  return {
    id: project.id,
    name: project.name,
    pageCount: project.pages.length,
    createdAt: project.createdAt,
  };
}

function publicProject(project: StoredProject): Project {
  const { id, name, createdAt, updatedAt, publishedAt, homePageId, url } = project;
  const home = project.pages.find((stored) => stored.page.id === homePageId)?.page ?? null;
  return {
    id,
    name,
    createdAt,
    updatedAt,
    publishedAt,
    homePageId,
    url,
    favourite: project.favourite ?? false,
    archived: Boolean(project.archivedAt),
    pageCount: project.pages.length,
    preview: projectPreview(project.tokens, home),
  };
}

function sameEmail(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export interface SiteData {
  settings: SiteSettings;
  tokens: DesignTokens;
  version: number;
  pages: PageSummary[];
}

/** A page added to a site (its version 0), or why not. */
export type CreatePageResult =
  | { ok: true; page: Page; version: number }
  | { ok: false; reason: 'not_found' | 'validation_failed' | 'too_many_pages' };

export type ChangePageResult =
  { ok: true; pages: PageEntry[] } | { ok: false; reason: 'not_found' | 'validation_failed' };

export type DeletePageResult = { ok: true } | { ok: false; reason: 'not_found' | 'home_page' };

export type SaveResult =
  | { ok: true; version: number }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'version_conflict'; currentVersion: number }
  | { ok: false; reason: 'invalid_operations'; message: string };

export interface MockDb extends ManageDb, BlogDb {
  workspaceState(
    userId: string,
    projectId: string,
  ): {
    snapshot: z.infer<typeof snapshotSchema>;
    revision: string;
    media: BlogData['media'];
  } | null;
  restoreWorkspace(
    userId: string,
    projectId: string,
    snapshot: z.infer<typeof snapshotSchema>,
    revision: string,
  ): boolean;
  duplicateWorkspace(userId: string, projectId: string, name: string): Project | null;
  reset(): void;
  findUserByEmail(email: string): User | undefined;
  checkCredentials(email: string, password: string): User | undefined;
  createUser(account: { name: string; email: string; password: string }): User;
  sessionUser(): User | null;
  /**
   * Who sends the requests: the Supabase access token of their `Authorization` header (null:
   * none, then the session of the login form counts). An account the mock does not know yet is
   * added, the demo e-mail being the demo account with its sample projects.
   */
  useBearer(token: string | null): void;
  startSession(userId: string): void;
  endSession(): void;
  listProjects(userId: string): Project[];
  findProject(userId: string, projectId: string): Project | undefined;
  createProject(userId: string, name: string): Project;
  /** "Любим" and "Архивирай": only what is given changes; undefined when it is not there. */
  markProject(
    userId: string,
    projectId: string,
    marks: { favourite?: boolean; archived?: boolean },
  ): Project | undefined;
  /** Deletes an own project with everything in it; false when it is not there. */
  deleteProject(userId: string, projectId: string): boolean;
  /** Deletes the sites and templates the user owns (`DELETE /auth/me`); how many went. */
  deleteMyData(userId: string): number;
  /** The user's templates, the newest first. */
  listTemplates(userId: string): MockTemplate[];
  /** A frozen copy of a site as a template; null when the site is not the user's. */
  saveTemplate(userId: string, projectId: string, name: string): MockTemplate | null;
  /** A new site from a template; null when it is not the user's template. */
  siteFromTemplate(userId: string, templateId: string, name: string): Project | null;
  deleteTemplate(userId: string, templateId: string): boolean;
  getSite(userId: string, projectId: string): SiteData | undefined;
  getPage(userId: string, projectId: string, pageId: string): StoredPage | undefined;
  /** Adds a page like the real API: every page's menu then lists it (`@ssb/pages`). */
  createPage(userId: string, projectId: string, title: string, copyOf?: string): CreatePageResult;
  /** Renames a page or moves it, like the real API; the pages as they are now. */
  changePage(
    userId: string,
    projectId: string,
    pageId: string,
    change: { title?: string; position?: number },
  ): ChangePageResult;
  /** Deletes a page (not the home page); its link leaves every menu. */
  deletePage(userId: string, projectId: string, pageId: string): DeletePageResult;
  saveOperations(
    userId: string,
    projectId: string,
    pageId: string,
    baseVersion: number,
    operations: Operation[],
  ): SaveResult;
  saveSiteOperations(
    userId: string,
    projectId: string,
    baseVersion: number,
    operations: SiteOperation[],
  ): SaveResult;
  publish(userId: string, projectId: string, url?: string): PublishResult | undefined;
  /** Demo only: the whole site, for building it into a real separate site. */
  siteForBuild(userId: string, projectId: string): unknown;
  /** The last check of the site online (null: not checked); undefined when it is not there. */
  getSiteCheck(userId: string, projectId: string): SiteCheck | null | undefined;
  /** Checks the site online; null when it is not published, undefined when it is not there. */
  runSiteCheck(userId: string, projectId: string): SiteCheck | null | undefined;
  getFormSettings(userId: string, projectId: string): { recipient: string | null } | undefined;
  getSiteIcon(userId: string, projectId: string): { icon: string | null } | undefined;
  saveSiteIcon(
    userId: string,
    projectId: string,
    icon: string | null,
  ): { icon: string | null } | undefined;
  saveFormSettings(
    userId: string,
    projectId: string,
    recipient: string | null,
  ): { recipient: string | null } | undefined;
  /** Keeps a report about an accessibility problem; anyone may send one. */
  addFeedback(report: Omit<StoredFeedback, 'id' | 'receivedAt'>): StoredFeedback;
  listFeedback(): StoredFeedback[];
}

/** The most pages a site may have (as in the real API). */
const maxPages = 30;

const entryOf = (page: Page): PageEntry => ({ id: page.id, slug: page.slug, title: page.title });

/** Every page's menu lists these pages: a new version of each page that changes. */
function syncMenus(project: StoredProject, entries: readonly PageEntry[]): void {
  for (const stored of project.pages) {
    const operations = menuOperations(stored.page, entries, project.settings.name);
    if (operations.length === 0) continue;
    stored.page = applyOps(stored.page, operations).page;
    stored.version += 1;
  }
}

/** Creates the mock database. With storage (localStorage in the browser) it survives reloads. */
export function createMockDb(storage: KeyValueStorage | null = null): MockDb {
  let data = load(storage) ?? seed();
  // Comes with every request, so it is not saved.
  let bearerUserId: string | null = null;

  function save() {
    writeStorage(storage, storageKey, JSON.stringify(data));
  }

  // Several tabs share the stored data, like clients of one server: every call reads it first.
  function refresh() {
    data = load(storage) ?? data;
  }

  const ownProject = (userId: string, projectId: string) =>
    data.projects.find((project) => project.id === projectId && project.ownerId === userId);

  const manage = manageMethods(
    ownProject,
    (userId) => data.users.find((user) => user.id === userId),
    () => save(),
  );

  const blog = blogMethods(ownProject, () => save());

  const db: MockDb = {
    ...manage,
    ...blog,
    workspaceState(userId, projectId) {
      const project = ownProject(userId, projectId);
      if (!project) return null;
      return {
        snapshot: copy({
          pages: project.pages.map((p) => p.page),
          tokens: project.tokens,
          settings: project.settings,
          homePageId: project.homePageId,
        }),
        revision: JSON.stringify([
          project.siteVersion,
          ...project.pages.map((p) => [p.page.id, p.version]),
        ]),
        media: copy(project.blog?.media ?? []),
      };
    },
    restoreWorkspace(userId, projectId, snapshot, revision) {
      const project = ownProject(userId, projectId);
      if (!project || db.workspaceState(userId, projectId)?.revision !== revision) return false;
      for (const page of snapshot.pages) if (!validate(page, registry).ok) return false;
      project.pages = snapshot.pages.map((page) => {
        const previous = project.pages.find((p) => p.page.id === page.id);
        const root = previous
          ? applyOps(previous.page, replaceOperations(previous.page, page.root.children)).page.root
          : page.root;
        return { page: { ...copy(page), root }, version: (previous?.version ?? -1) + 1 };
      });
      project.tokens = copy(snapshot.tokens);
      project.settings = copy(snapshot.settings);
      project.homePageId = snapshot.homePageId;
      project.siteVersion++;
      project.updatedAt = new Date().toISOString();
      save();
      return true;
    },
    listTemplates(userId) {
      return data.projects
        .filter((project) => project.ownerId === userId && project.isTemplate)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(templateOf);
    },

    saveTemplate(userId, projectId, name) {
      const copied = db.duplicateWorkspace(userId, projectId, name);
      const stored = copied && data.projects.find((project) => project.id === copied.id);
      if (!stored) return null;
      stored.isTemplate = true;
      save();
      return templateOf(stored);
    },

    siteFromTemplate(userId, templateId, name) {
      if (!ownProject(userId, templateId)?.isTemplate) return null;
      const copied = db.duplicateWorkspace(userId, templateId, name);
      const stored = copied && data.projects.find((project) => project.id === copied.id);
      if (!stored) return null;
      stored.isTemplate = false;
      save();
      return publicProject(stored);
    },

    deleteTemplate(userId, templateId) {
      if (!ownProject(userId, templateId)?.isTemplate) return false;
      return db.deleteProject(userId, templateId);
    },

    duplicateWorkspace(userId, projectId, name) {
      const source = ownProject(userId, projectId);
      if (!source) return null;
      const project = copy(source);
      project.id = crypto.randomUUID();
      project.name = name;
      project.settings.name = name;
      project.siteVersion = 0;
      project.url = null;
      project.publishedAt = null;
      project.createdAt = project.updatedAt = new Date().toISOString();
      project.manage = emptyManageData();
      project.pages = project.pages.map((p) => ({ page: p.page, version: 0 }));
      for (const post of project.blog?.posts ?? []) {
        post.id = crypto.randomUUID();
        post.status = 'draft';
        post.publishAt = null;
        post.publishedAt = null;
        post.version = 1;
      }
      data.projects.push(project);
      save();
      return publicProject(project);
    },
    reset() {
      data = seed();
      bearerUserId = null;
      save();
    },

    findUserByEmail(email) {
      const user = data.users.find((candidate) => sameEmail(candidate.email, email));
      return user && publicUser(user);
    },

    checkCredentials(email, password) {
      const user = data.users.find((candidate) => sameEmail(candidate.email, email));
      return user && user.password === password ? publicUser(user) : undefined;
    },

    createUser({ name, email, password }) {
      const user: StoredUser = {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: email.trim(),
        password,
      };
      data.users.push(user);
      save();
      return publicUser(user);
    },

    sessionUser() {
      const id = bearerUserId ?? data.sessionUserId;
      const user = data.users.find((candidate) => candidate.id === id);
      return user ? publicUser(user) : null;
    },

    useBearer(token) {
      const claims = token ? readToken(token) : null;
      if (!claims) {
        bearerUserId = null;
        return;
      }
      const email = claims.email ?? '';
      const id = sameEmail(email, demoAccount.email) ? demoUserId : claims.sub;
      if (!data.users.some((user) => user.id === id)) {
        const name = claims.user_metadata?.display_name;
        data.users.push({
          id,
          name: typeof name === 'string' && name.trim() ? name.trim() : email,
          email,
          // Signs in with Supabase only, never with the old login form.
          password: '',
        });
        save();
      }
      bearerUserId = id;
    },

    startSession(userId) {
      data.sessionUserId = userId;
      save();
    },

    endSession() {
      data.sessionUserId = null;
      save();
    },

    listProjects(userId) {
      return data.projects
        .filter((project) => project.ownerId === userId && !project.isTemplate)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map(publicProject);
    },

    findProject(userId, projectId) {
      const project = ownProject(userId, projectId);
      return project && publicProject(project);
    },

    createProject(userId, name) {
      const now = new Date().toISOString();
      const home = createPage({ id: crypto.randomUUID(), title: 'Начало' });
      const project: StoredProject = {
        id: crypto.randomUUID(),
        ownerId: userId,
        name: name.trim(),
        createdAt: now,
        updatedAt: now,
        publishedAt: null,
        homePageId: home.id,
        url: null,
        settings: { name: name.trim(), language: 'bg' },
        tokens: copy(defaultTokens),
        siteVersion: 0,
        pages: [{ page: home, version: 0 }],
      };
      data.projects.push(project);
      save();
      return publicProject(project);
    },

    markProject(userId, projectId, { favourite, archived }) {
      const project = ownProject(userId, projectId);
      if (!project) return undefined;
      if (favourite !== undefined) project.favourite = favourite;
      if (archived !== undefined) project.archivedAt = archived ? new Date().toISOString() : null;
      save();
      return publicProject(project);
    },

    deleteProject(userId, projectId) {
      if (!ownProject(userId, projectId)) return false;
      data.projects = data.projects.filter((project) => project.id !== projectId);
      save();
      return true;
    },

    deleteMyData(userId) {
      const before = data.projects.length;
      data.projects = data.projects.filter((project) => project.ownerId !== userId);
      save();
      return before - data.projects.length;
    },

    getSite(userId, projectId) {
      const project = ownProject(userId, projectId);
      if (!project) return undefined;
      return {
        settings: project.settings,
        tokens: project.tokens,
        version: project.siteVersion,
        pages: project.pages.map(({ page }) => ({
          id: page.id,
          slug: page.slug,
          title: page.title,
        })),
      };
    },

    getPage(userId, projectId, pageId) {
      return ownProject(userId, projectId)?.pages.find((stored) => stored.page.id === pageId);
    },

    changePage(userId, projectId, pageId, change) {
      const project = ownProject(userId, projectId);
      const stored = project?.pages.find((candidate) => candidate.page.id === pageId);
      if (!project || !stored) return { ok: false, reason: 'not_found' };
      if (change.title !== undefined) {
        const title = change.title.trim();
        if (!title || title.length > maxTitleLength) {
          return { ok: false, reason: 'validation_failed' };
        }
        if (title !== stored.page.title) {
          stored.page = retitledPage(
            stored.page,
            title,
            project.pages.map((candidate) => entryOf(candidate.page)),
          );
          stored.version += 1;
        }
      }
      if (change.position !== undefined) {
        const ordered = movedPages(
          project.pages.map((candidate) => ({ ...entryOf(candidate.page), stored: candidate })),
          pageId,
          change.position,
        );
        project.pages = ordered.map((entry) => entry.stored);
      }
      const entries = project.pages.map((candidate) => entryOf(candidate.page));
      syncMenus(project, entries);
      project.updatedAt = new Date().toISOString();
      save();
      return { ok: true, pages: entries };
    },

    createPage(userId, projectId, rawTitle, copyOf) {
      const project = ownProject(userId, projectId);
      if (!project) return { ok: false, reason: 'not_found' };
      const title = rawTitle.trim();
      if (!title || title.length > maxTitleLength)
        return { ok: false, reason: 'validation_failed' };
      if (project.pages.length >= maxPages) return { ok: false, reason: 'too_many_pages' };
      const home = project.pages.find((stored) => stored.page.id === project.homePageId)?.page;
      const slug = pageSlug(
        title,
        project.pages.map((stored) => stored.page.slug),
      );
      const source = copyOf
        ? project.pages.find((stored) => stored.page.id === copyOf)?.page
        : undefined;
      if (copyOf && !source) return { ok: false, reason: 'not_found' };
      const id = crypto.randomUUID();
      const created = source
        ? copyOfPage(source, id, title, slug)
        : newPage({ id, title, slug, home: home ?? null });
      const entries = [...project.pages.map((stored) => entryOf(stored.page)), entryOf(created)];
      const page = applyOps(created, menuOperations(created, entries, project.settings.name)).page;
      syncMenus(project, entries);
      project.pages.push({ page, version: 0 });
      project.updatedAt = new Date().toISOString();
      save();
      return { ok: true, page: copy(page), version: 0 };
    },

    deletePage(userId, projectId, pageId) {
      const project = ownProject(userId, projectId);
      if (!project?.pages.some((stored) => stored.page.id === pageId)) {
        return { ok: false, reason: 'not_found' };
      }
      if (pageId === project.homePageId) return { ok: false, reason: 'home_page' };
      project.pages = project.pages.filter((stored) => stored.page.id !== pageId);
      syncMenus(
        project,
        project.pages.map((stored) => entryOf(stored.page)),
      );
      project.updatedAt = new Date().toISOString();
      save();
      return { ok: true };
    },

    saveOperations(userId, projectId, pageId, baseVersion, operations) {
      const project = ownProject(userId, projectId);
      const stored = project?.pages.find((candidate) => candidate.page.id === pageId);
      if (!project || !stored) return { ok: false, reason: 'not_found' };
      if (baseVersion !== stored.version) {
        return { ok: false, reason: 'version_conflict', currentVersion: stored.version };
      }

      // Like the real API: apply all operations or none, then check the result.
      let next: Page;
      try {
        next = applyOps(stored.page, operations).page;
      } catch (error) {
        if (error instanceof OperationError) {
          return { ok: false, reason: 'invalid_operations', message: error.message };
        }
        throw error;
      }
      const checked = validate(next, registry);
      if (!checked.ok) {
        return {
          ok: false,
          reason: 'invalid_operations',
          message: checked.issues[0]?.message ?? '',
        };
      }

      stored.page = next;
      stored.version += 1;
      project.updatedAt = new Date().toISOString();
      save();
      return { ok: true, version: stored.version };
    },

    saveSiteOperations(userId, projectId, baseVersion, operations) {
      const project = ownProject(userId, projectId);
      if (!project) return { ok: false, reason: 'not_found' };
      if (baseVersion !== project.siteVersion) {
        return { ok: false, reason: 'version_conflict', currentVersion: project.siteVersion };
      }
      // Like the real API: apply all operations or none.
      try {
        project.tokens = applySiteOps(project.tokens, operations).tokens;
      } catch (error) {
        return {
          ok: false,
          reason: 'invalid_operations',
          message: error instanceof Error ? error.message : '',
        };
      }
      project.siteVersion += 1;
      project.updatedAt = new Date().toISOString();
      save();
      return { ok: true, version: project.siteVersion };
    },

    siteForBuild(userId, projectId) {
      const project = ownProject(userId, projectId);
      if (!project) return undefined;
      return {
        pages: project.pages.map((stored) => stored.page),
        tokens: project.tokens,
        settings: project.settings,
      };
    },

    publish(userId, projectId, url) {
      const project = ownProject(userId, projectId);
      if (!project) return undefined;
      project.publishedAt = new Date().toISOString();
      project.url = url ?? demoSiteUrl(project.id);
      project.siteCheck = null;
      save();
      const result = { publishedAt: project.publishedAt, url: project.url };
      manage.recordPublication(userId, projectId, result);
      return result;
    },

    getSiteCheck(userId, projectId) {
      const project = ownProject(userId, projectId);
      return project && (project.siteCheck ?? null);
    },

    runSiteCheck(userId, projectId) {
      const project = ownProject(userId, projectId);
      if (!project) return undefined;
      if (!project.publishedAt || !project.url) return null;
      project.siteCheck = mockSiteCheck(
        project.pages.map((stored) => stored.page),
        project.url,
      );
      save();
      return project.siteCheck;
    },

    getFormSettings(userId, projectId) {
      const project = ownProject(userId, projectId);
      return project && { recipient: project.forms?.recipient ?? null };
    },

    getSiteIcon(userId, projectId) {
      const project = ownProject(userId, projectId);
      return project && { icon: project.icon ?? null };
    },

    saveSiteIcon(userId, projectId, icon) {
      const project = ownProject(userId, projectId);
      if (!project) return undefined;
      project.icon = icon;
      save();
      return { icon };
    },

    saveFormSettings(userId, projectId, recipient) {
      const project = ownProject(userId, projectId);
      if (!project) return undefined;
      project.forms = { ...project.forms, recipient };
      save();
      return { recipient };
    },

    addFeedback(report) {
      const stored: StoredFeedback = {
        ...report,
        id: `feedback-${(data.feedback?.length ?? 0) + 1}`,
        receivedAt: new Date().toISOString(),
      };
      data.feedback = [...(data.feedback ?? []), stored];
      save();
      return stored;
    },

    listFeedback() {
      return [...(data.feedback ?? [])];
    },
  };

  return Object.fromEntries(
    Object.entries(db).map(([name, method]) => [
      name,
      (...args: unknown[]) => {
        if (name !== 'reset') refresh();
        return (method as (...values: unknown[]) => unknown)(...args);
      },
    ]),
  ) as unknown as MockDb;
}
