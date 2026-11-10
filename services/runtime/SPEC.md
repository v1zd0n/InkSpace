# @ssb/runtime

## Purpose

The server part of published sites. Built so far: the feature module system (B9), the public server for sites (B10), the contact form module (B11) and the visits module (B13). A feature module is one piece of a site that needs a server: blocks it brings + public endpoints for visitors + the data of its panel in the Management tab + its settings. Contact forms (B11), visitor stats (B13), and later events, newsletter and gallery are modules.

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

### The public server (B10)

`buildRuntime({ registry, store, sites, turnstile, rateLimit, logger?, trustProxy? })` → a Fastify server:

| Request                                                 | Answer                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| `GET /health`                                           | `{ status: 'ok' }`                                            |
| `GET/POST/PUT/DELETE /sites/<key>/m/<module id>/<path>` | the module endpoint's answer (via `dispatch`)                 |
| `OPTIONS /sites/<key>/m/…`                              | CORS preflight: 204 for the site's own origins, 403 otherwise |

- `sites: SiteDirectory { findByKey(key) }` → `RuntimeSite { siteId, key, origins, turnstile, language?, modules }`. `memorySiteDirectory` for tests; the API keeps the real list (its published projects, `services/api/src/runtime/sites.ts`).
- Site keys: `createSiteKey()` → `site_` + 16 random bytes (base64url). Public (they are in the site's pages), but unguessable, so nobody can post to a site that is not published.
- Bodies: JSON or a plain HTML form (`application/x-www-form-urlencoded`), so forms work without JavaScript; at most 64 KB.
- A plain HTML form post gets a short page instead of JSON, in the site's `language` (default `bg`): "Благодарим! Съобщението ви е изпратено." or what went wrong (fields, too many messages, any other error), with a link back to the page it came from when that page is one of the site's addresses, else to the site's home page. Calls from JavaScript keep getting JSON.
- `rateLimit: createRateLimiter({ limit, windowMs })`: a fixed window per visitor address and site, in memory.
- `turnstile: TurnstileVerifier { verify(token, ip) }`: `fakeTurnstile()` accepts only Cloudflare's dummy token `XXXX.DUMMY.TOKEN.XXXX`; `cloudflareTurnstile({ secret })` asks Cloudflare's `siteverify` (secret from `.env`, `TURNSTILE_SECRET`; not used in tests).
- Errors: `404 not_found`, `403 origin_not_allowed`, `429 rate_limited` with `Retry-After`, `400 spam_check_failed`, and the module's own answers.

### Owner endpoints (B11)

Modules can also have `manage: (r) => [...]` routes for the site's owner. Only the API reaches them, after it has checked the owner's session and role, with the service token (`manageToken`, from `.env` as `RUNTIME_MANAGE_TOKEN`) in `Authorization: Bearer …`:

| Request                                                            | Answer                                        |
| ------------------------------------------------------------------ | --------------------------------------------- |
| `GET /manage/sites/<site id>/modules?language=bg\|en`              | `{ items: FeatureModule[] }` (the API's list) |
| `GET /manage/sites/<site id>/panels/<module id>`                   | the module's panel data, 404 when none or off |
| `GET/POST/PUT/DELETE /manage/sites/<site id>/m/<module id>/<path>` | the module's owner endpoint                   |

A wrong or missing token is `401 unauthorized`. A handler may answer with its own headers and a text body (a CSV file).

### Email

- `smtpMailer({ host, port, user, password, from })` sends through any SMTP server with nodemailer (MIT-0): port 465 speaks TLS at once, every other port must switch to TLS (STARTTLS) before logging in, so mail never goes as plain text; without a user it sends without logging in. The sender is always `from`; a message's `replyTo` (the visitor of a contact form) is where answers go. A failure is thrown to the caller. `memoryMailer` and `consoleMailer` are for tests and development.

### The contact form module (B11)

`contactFormModule({ mailer })`, id `contact-form`, for the `contact-form` block.

- Settings: `{ recipient: email | null, language: 'bg' | 'en' }` (defaults `null`, `bg`); `recipient` is the API's `FormSettings.recipient`.
- `POST /sites/<key>/m/contact-form/submit` with `{ formId, name, email, message }` (`formId` is the block's id; a published form sends it in the address instead, `?formId=<block id>`, since the form has no field for it) → `201 { ok: true }`; neither: `400` with `fields.formId`. The limits are the block's: name ≤ 100, email ≤ 254 and valid, message ≤ 5000; everything trimmed, and control characters in one-line fields (name, formId) become spaces, so nothing can add an email header.
- The message is kept first, then emailed to `recipient` with the sender as `Reply-To`. No recipient: kept, no email. The email fails: still kept (and logged), the visitor still gets 201, the owner sees it in the Management tab.
- Owner endpoints: `GET …/m/contact-form/submissions[?formId=…]` → `{ items: Submission[] }` newest first (`Submission { id, formId, receivedAt, name, email, message }` of openapi.yaml), and `GET …/submissions/csv[?formId=…]` → `submissions.csv`.
- Panel data: `{ recipient, forms: { [formId]: count }, total }`.
- CSV: RFC 4180 (commas, quotes doubled, CRLF), a UTF-8 BOM so Excel shows Cyrillic, and a `'` before any cell starting with `=`, `+`, `-`, `@`, tab or CR, so no spreadsheet runs a visitor's text as a formula.
- `Mailer { send({ to, subject, text, replyTo }) }`: `memoryMailer()` for tests, `consoleMailer()` for local trying; the real provider (SMTP or an email API with its key in `.env`) goes behind the same interface.

### The visits module (B13)

`visitsModule()`, id `visits`, no blocks, no settings; the API turns it on for every published site.

- `POST /sites/<key>/m/visits/hit` with `{ path }` (a path of the site: starts with `/`, no query, at most 300 characters) keeps `{ path }` in the collection `hits` and answers 204. Requests whose User-Agent is missing or looks like a robot (search engines, link previews, monitors, headless browsers) answer 204 too and keep nothing.
- Nothing personal is kept: no cookie, no IP address, no browser details; only the path and the time. So visitors need not be asked for consent.
- `visitBeaconScript(endpoint)`: the script a published page ends with. It sends `{ path: location.pathname }` once with `navigator.sendBeacon` (plain text, so the browser needs no CORS preflight), or `fetch` with `keepalive` where there is no beacon. The endpoint is written as JSON with `<` escaped, so it cannot close the script.
- The public server reads a `text/plain` body as JSON (what `sendBeacon` sends); text that is not JSON is 400.
- The API adds the visits up per day and page (`GET /projects/{id}/analytics`).

### Trying it locally

```sh
# Terminal 1: the service token is any word you choose (without it: dev-manage-token)
RUNTIME_MANAGE_TOKEN=pick-a-word pnpm --filter @ssb/runtime dev   # http://127.0.0.1:3002

# Terminal 2: a visitor sends a message to the demo site
curl -X POST http://127.0.0.1:3002/sites/site_demo000000000000000000/m/contact-form/submit \
  -H "content-type: application/json" \
  -d '{"formId":"form-1","name":"Ана","email":"ana@example.bg","message":"Здравейте"}'

# The owner's list and CSV (what the API will call)
TOKEN=pick-a-word
curl -H "authorization: Bearer $TOKEN" http://127.0.0.1:3002/manage/sites/demo/m/contact-form/submissions
curl -H "authorization: Bearer $TOKEN" http://127.0.0.1:3002/manage/sites/demo/m/contact-form/submissions/csv
```

The email to the owner is printed in the terminal; everything is in memory and gone after a restart.

## Depends on

- zod, fastify, @fastify/formbody (MIT). No database yet; no other workspace package (block types are passed in as `blockTypes`).

## Rules

- Every module is checked when the registry is made, so a broken module stops the server start instead of failing for a visitor: kebab-case id, no id twice, defaults that fit the settings schema, known block types (when `blockTypes` is given), paths like `/a/b-c`, no method + path twice.
- A module never sees another site's or another module's data: its store is always scoped to one site and one module.
- A module that is off for a site has no endpoints for that site (404, the same as unknown).
- Handlers return `{ status, body }` and know nothing about the HTTP server, so modules are tested without it and B10 can mount them under `/sites/<site key>/m/<module id><path>`.
- Checks run in this order: a known site key (404 otherwise, also for keys that are not even well-formed), the request's `Origin` is one of the site's addresses (403 otherwise; requests without `Origin` are not from a browser page and pass), the rate limit (429), then for POST and PUT the honeypot and Turnstile.
- Honeypot: the hidden field `website` (`HONEYPOT_FIELD`). When a bot fills it, the answer is `200 { ok: true }` and nothing is kept, so the bot learns nothing. The contact form block needs this field (see the report to A: `packages/blocks`).
- Turnstile: when the site has it on, every POST and PUT needs a valid `cf-turnstile-response`; reads never do. Both fields are removed before the module sees the body.

## Done when

- A test module (a guestbook) runs through `dispatch`: its endpoint saves and lists data per site, uses the site's settings, 404 when off, 400 with fields for a bad body, 500 without details when it throws.
- Broken definitions are refused by `createModuleRegistry`.
- The catalog matches the API's `FeatureModule`; panel data is loaded with the site's own store.
- Contact form (B11): a message is kept and emailed with Reply-To; kept without a recipient and when the email fails; bad fields are 400; the list is newest first per form; the CSV quotes, defuses formulas and has a BOM; nothing is readable without the service token.
- Server (B10): through `app.inject`, a known key runs the endpoint and an unknown one is 404; JSON and plain form posts work; CORS answers and preflights only for the site's origins; over the limit is 429 with `Retry-After` and passes again later; a filled honeypot saves nothing; Turnstile is needed for posts when on and never for reads.

## Out of scope

- A rate limit shared by several runtime processes (needs a shared counter).
- Unique visitors, sources of visits and other statistics that would need a cookie or personal data. A real email provider (until then the API prints the owner's email to its log).
- Storing which modules a project has on (the API's `modules` endpoints) and the studio's panels (A17).
