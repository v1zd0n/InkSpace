import type { z } from 'zod';

/** A saved record of a module: what a visitor sent, an event, … */
export interface StoredRecord {
  id: string;
  createdAt: Date;
  data: Record<string, unknown>;
}

/** The data of one module on one site; a module never sees another site's data. */
export interface ScopedStore {
  insert(collection: string, data: Record<string, unknown>): Promise<StoredRecord>;
  /** Newest first. */
  list(collection: string, options?: { limit?: number }): Promise<StoredRecord[]>;
  count(collection: string): Promise<number>;
}

export interface ModuleStore {
  forModule(siteId: string, moduleId: string): ScopedStore;
}

/** What every module handler gets besides the request. */
export interface ModuleContext<S> {
  siteId: string;
  settings: S;
  store: ScopedStore;
}

export interface ModuleRequest<B> {
  body: B;
  /** Request headers in lower case, e.g. for a spam check (B10). */
  headers: Record<string, string | undefined>;
  /** Query string values, e.g. `?formId=…`. */
  query: Record<string, string | undefined>;
}

export interface ModuleResponse {
  status: number;
  /** Sent as JSON, or as it is when it is a string (e.g. a CSV file). */
  body: unknown;
  headers?: Record<string, string>;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

export interface ModuleRoute<S> {
  method: HttpMethod;
  /** Starts with `/`; public at `/sites/<site key>/m/<module id><path>` (B10). */
  path: string;
  /** Checked before the handler runs; a body that does not fit is 400 `validation_failed`. */
  body: z.ZodType | null;
  handler(request: ModuleRequest<unknown>, ctx: ModuleContext<S>): Promise<ModuleResponse>;
}

type Handler<B, S> = (request: ModuleRequest<B>, ctx: ModuleContext<S>) => Promise<ModuleResponse>;

/** Makes routes whose handlers get the body typed by its schema. */
export interface RouteBuilder<S = unknown> {
  get(path: string, handler: Handler<undefined, S>): ModuleRoute<S>;
  delete(path: string, handler: Handler<undefined, S>): ModuleRoute<S>;
  post<B>(path: string, body: z.ZodType<B>, handler: Handler<B, S>): ModuleRoute<S>;
  put<B>(path: string, body: z.ZodType<B>, handler: Handler<B, S>): ModuleRoute<S>;
}

export interface ModuleLabels {
  name: string;
  description: string;
}

/**
 * A feature module: blocks it brings, public endpoints for published sites, the data of its
 * panel in the Management tab and its settings. See SPEC.md.
 */
export interface ModuleDefinition<S> {
  /** kebab-case, e.g. `contact-form`; also the panel id in the studio. */
  id: string;
  /** Shown in the studio's module list (Bulgarian first, English for the English studio). */
  labels: { bg: ModuleLabels; en: ModuleLabels };
  /** Block types from @ssb/blocks that this module's blocks need. */
  blocks: string[];
  settings: z.ZodType<S>;
  defaultSettings: S;
  routes?: (r: RouteBuilder<S>) => ModuleRoute<S>[];
  /**
   * Endpoints for the site's owner (Management tab), reached only through the API with the
   * owner's session: `/manage/sites/<site id>/m/<module id><path>` with the service token.
   */
  manage?: (r: RouteBuilder<S>) => ModuleRoute<S>[];
  /** The data its panel in the Management tab shows; read with the owner's session (API). */
  panel?: { load(ctx: ModuleContext<S>): Promise<unknown> };
}

/** Which modules a site has switched on, with their saved settings. */
export interface SiteModules {
  siteId: string;
  modules: Record<string, { enabled: boolean; settings: unknown } | undefined>;
}

/** One entry of the API's `GET /projects/{id}/modules` (`FeatureModule` in openapi.yaml). */
export interface FeatureModuleInfo {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}
