import type { ModuleRegistry } from './registry.js';
import type { HttpMethod, ModuleResponse, ModuleStore, SiteModules } from './types.js';

export interface ModuleCall {
  moduleId: string;
  method: HttpMethod;
  /** The part after `/m/<module id>`, e.g. `/entries`. */
  path: string;
  body?: unknown;
  headers?: Record<string, string | undefined>;
  query?: Record<string, string | undefined>;
  /** `public` for visitors (default), `manage` for the site's owner. */
  scope?: 'public' | 'manage';
}

const notFound: ModuleResponse = { status: 404, body: { code: 'not_found' } };

/**
 * Runs one public module endpoint for one site: finds the module and the route, checks that
 * the site has the module on, checks the body, and calls the handler with the site's settings
 * and the site's own store. Errors inside a module never leak their details to visitors.
 */
export async function dispatch(
  registry: ModuleRegistry,
  store: ModuleStore,
  site: SiteModules,
  call: ModuleCall,
): Promise<ModuleResponse> {
  const module = registry.get(call.moduleId);
  const state = site.modules[call.moduleId];
  if (!module || !state?.enabled) return notFound;
  const routes =
    call.scope === 'manage' ? registry.manageRoutes(module.id) : registry.routes(module.id);
  const route = routes.find(
    (candidate) => candidate.method === call.method && candidate.path === call.path,
  );
  if (!route) return notFound;

  let body: unknown = undefined;
  if (route.body) {
    const parsed = route.body.safeParse(call.body);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || '_';
        fields[key] ??= issue.code;
      }
      return { status: 400, body: { code: 'validation_failed', fields } };
    }
    body = parsed.data;
  }

  try {
    return await route.handler(
      { body, headers: call.headers ?? {}, query: call.query ?? {} },
      {
        siteId: site.siteId,
        settings: registry.settings(module.id, state.settings),
        store: store.forModule(site.siteId, module.id),
      },
    );
  } catch (error) {
    console.error(`module ${module.id} ${call.method} ${call.path} failed`, error);
    return { status: 500, body: { code: 'module_failed' } };
  }
}
