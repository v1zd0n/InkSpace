import { routeBuilder } from './define.js';
import type {
  FeatureModuleInfo,
  ModuleDefinition,
  ModuleRoute,
  ModuleStore,
  SiteModules,
} from './types.js';

/** A module definition whose settings type is no longer known (inside the registry). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyModule = ModuleDefinition<any>;

export class ModuleDefinitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModuleDefinitionError';
  }
}

export interface ModuleRegistry {
  list(): AnyModule[];
  get(id: string): AnyModule | undefined;
  /** The module's public routes, made once when the registry is created. */
  routes(id: string): ModuleRoute<unknown>[];
  /** The module's routes for the site's owner. */
  manageRoutes(id: string): ModuleRoute<unknown>[];
  /** Saved settings merged over the defaults and checked; throws when they do not fit. */
  settings(id: string, saved: unknown): unknown;
  /** The module list for the studio (`GET /projects/{id}/modules`). */
  catalog(language: 'bg' | 'en', site: SiteModules): FeatureModuleInfo[];
  /** The data of the module's Management panel, or null when it has none or is off. */
  panelData(
    id: string,
    site: SiteModules,
    store: ModuleStore,
    siteId?: string,
  ): Promise<unknown | null>;
}

const idPattern = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const pathPattern = /^(\/[a-z0-9-]+)+$/;

/**
 * Checks every module when the server starts, so a broken module stops the start instead of
 * failing for a visitor later. `blockTypes`: the block types of @ssb/blocks, to check `blocks`.
 */
export function createModuleRegistry(
  modules: AnyModule[],
  options: { blockTypes?: Iterable<string> } = {},
): ModuleRegistry {
  const byId = new Map<string, AnyModule>();
  const routesById = new Map<string, ModuleRoute<unknown>[]>();
  const manageById = new Map<string, ModuleRoute<unknown>[]>();
  const knownBlocks = options.blockTypes ? new Set(options.blockTypes) : null;

  for (const module of modules) {
    const fail = (message: string): never => {
      throw new ModuleDefinitionError(`Module ${module.id}: ${message}`);
    };
    if (!idPattern.test(module.id)) fail('the id must be kebab-case');
    if (byId.has(module.id)) fail('defined twice');
    if (!module.settings.safeParse(module.defaultSettings).success) {
      fail('the default settings do not fit its settings schema');
    }
    for (const block of module.blocks) {
      if (knownBlocks && !knownBlocks.has(block)) fail(`unknown block type ${block}`);
    }
    const checkRoutes = (routes: ModuleRoute<unknown>[]) => {
      const seen = new Set<string>();
      for (const route of routes) {
        if (!pathPattern.test(route.path)) fail(`bad path ${route.path}`);
        const key = `${route.method} ${route.path}`;
        if (seen.has(key)) fail(`route ${key} defined twice`);
        seen.add(key);
      }
      return routes;
    };
    byId.set(module.id, module);
    routesById.set(module.id, checkRoutes(module.routes?.(routeBuilder()) ?? []));
    manageById.set(module.id, checkRoutes(module.manage?.(routeBuilder()) ?? []));
  }

  const settings = (id: string, saved: unknown) => {
    const module = byId.get(id);
    if (!module) throw new ModuleDefinitionError(`Unknown module ${id}`);
    const merged =
      saved && typeof saved === 'object'
        ? { ...module.defaultSettings, ...saved }
        : module.defaultSettings;
    return module.settings.parse(merged);
  };

  return {
    list: () => [...byId.values()],
    get: (id) => byId.get(id),
    routes: (id) => routesById.get(id) ?? [],
    manageRoutes: (id) => manageById.get(id) ?? [],
    settings,
    catalog: (language, site) =>
      [...byId.values()].map((module) => ({
        id: module.id,
        name: module.labels[language].name,
        description: module.labels[language].description,
        enabled: site.modules[module.id]?.enabled ?? false,
      })),
    async panelData(id, site, store, siteId = site.siteId) {
      const module = byId.get(id);
      const state = site.modules[id];
      if (!module?.panel || !state?.enabled || siteId !== site.siteId) return null;
      return module.panel.load({
        siteId,
        settings: settings(id, state.settings),
        store: store.forModule(siteId, id),
      });
    },
  };
}
