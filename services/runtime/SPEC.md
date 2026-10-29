# @ssb/runtime

## Purpose

The server part of published sites. Built so far (B9): the feature module system. A feature module is one piece of a site that needs a server: blocks it brings + public endpoints for visitors + the data of its panel in the Management tab + its settings. Contact forms (B11), visitor stats (B13), and later events, newsletter and gallery are modules. The public HTTP server for sites (site keys, CORS, rate limits, spam checks) comes in B10.

## Inputs

### The module interface

```ts
const guestbook = defineModule({
  id: 'guestbook', // kebab-case; also the panel id in the studio
  labels: {
    bg: { name: 'Книга за гости', description: '…' },
    en: { name: 'Guestbook', description: '…' },
  },
  blocks: ['contact-form'], // block types of @ssb/blocks the module needs
  settings: z.object({ open: z.boolean() }), // the site owner's settings (Zod)
  defaultSettings: { open: true },
  routes: (r) => [
    // public endpoints for visitors
    r.post('/entries', z.object({ text: z.string() }), async ({ body, headers }, ctx) => {
      await ctx.store.insert('entries', { text: body.text });
      return { status: 201, body: {} };
    }),
    r.get('/entries', async (_request, ctx) => ({
      status: 200,
      body: await ctx.store.list('entries'),
    })),
  ],
  panel: { load: async (ctx) => ({ entries: await ctx.store.count('entries') }) }, // Management tab data
});
```

- `ctx` is `{ siteId, settings, store }`: the settings are the site's saved settings over the defaults, already checked; `store` holds only this module's data on this site.
- A route's body is checked with its Zod schema before the handler runs; the handler gets it typed.
- `SiteModules { siteId, modules: { [id]: { enabled, settings } } }`: which modules a site has on, with its saved settings (the API stores it per project).
- `ModuleStore.forModule(siteId, moduleId)` → `ScopedStore { insert, list (newest first, limit), count }`. `memoryModuleStore()` for tests and development; a PostgreSQL store comes with B11.

## Outputs

- `createModuleRegistry(modules, { blockTypes? })` → `ModuleRegistry`:
  - `list()`, `get(id)`, `routes(id)`.
  - `settings(id, saved)`: saved settings merged over the defaults and checked (throws when they do not fit).
  - `catalog(language, site)`: the list for `GET /projects/{projectId}/modules` (`FeatureModule { id, name, description, enabled }` of openapi.yaml).
  - `panelData(id, site, store)`: the data of the module's Management panel, `null` when it has none or is off.
- `dispatch(registry, store, site, { moduleId, method, path, body, headers })` → `{ status, body }`: runs one public endpoint.
  - `404 not_found`: unknown module, module off for this site, or unknown route.
  - `400 validation_failed` with `fields` (field path → Zod issue code) when the body does not fit.
  - `500 module_failed` when the handler throws; the details go to the server log only.

## Depends on

- zod (MIT). No database yet; no other workspace package (block types are passed in as `blockTypes`).

## Rules

- Every module is checked when the registry is made, so a broken module stops the server start instead of failing for a visitor: kebab-case id, no id twice, defaults that fit the settings schema, known block types (when `blockTypes` is given), paths like `/a/b-c`, no method + path twice.
- A module never sees another site's or another module's data: its store is always scoped to one site and one module.
- A module that is off for a site has no endpoints for that site (404, the same as unknown).
- Handlers return `{ status, body }` and know nothing about the HTTP server, so modules are tested without it and B10 can mount them under `/sites/<site key>/m/<module id><path>`.

## Done when

- A test module (a guestbook) runs through `dispatch`: its endpoint saves and lists data per site, uses the site's settings, 404 when off, 400 with fields for a bad body, 500 without details when it throws.
- Broken definitions are refused by `createModuleRegistry`.
- The catalog matches the API's `FeatureModule`; panel data is loaded with the site's own store.

## Out of scope

- The HTTP server, site keys, CORS, rate limits and spam checks (B10).
- Real modules: contact form (B11), visitor stats (B13).
- Storing which modules a project has on (the API's `modules` endpoints) and the studio's panels (A17).
