import type { HttpMethod, ModuleDefinition, ModuleRoute, RouteBuilder } from './types.js';

/** Returns the definition as it is; it exists so TypeScript can infer the settings type. */
export function defineModule<S>(definition: ModuleDefinition<S>): ModuleDefinition<S> {
  return definition;
}

export function routeBuilder<S>(): RouteBuilder<S> {
  const route = (
    method: HttpMethod,
    path: string,
    body: ModuleRoute<S>['body'],
    handler: unknown,
  ) => ({ method, path, body, handler }) as ModuleRoute<S>;
  return {
    get: (path, handler) => route('GET', path, null, handler),
    delete: (path, handler) => route('DELETE', path, null, handler),
    post: (path, body, handler) => route('POST', path, body, handler),
    put: (path, body, handler) => route('PUT', path, body, handler),
  };
}
