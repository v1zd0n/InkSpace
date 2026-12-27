# Cloudflare

Two Workers on the `inkspace.app` zone. They are plain ES modules with no dependencies, so they
need no build.

| Worker            | Where                                                | What                                                        |
| ----------------- | ---------------------------------------------------- | ----------------------------------------------------------- |
| `inkspace-sites`  | route `*.inkspace.app/*`, and its `workers.dev` name | every published site; the API deploys to it                 |
| `inkspace-status` | `status.inkspace.app` (custom domain and route)      | the status page, checking the services every 5 minutes (D1) |

```
                       ┌── Cloudflare (proxy, TLS) ─────────────────────────────────┐
inkspace.app ────────▶ │ A 63.188.207.113 (proxied) ───────────────▶ AWS Lightsail  │ studio, /api, /media
forms.inkspace.app ──▶ │ A 63.188.207.113 (proxied), no Worker ────▶ AWS Lightsail  │ forms, visits
<name>.inkspace.app ─▶ │ *  AAAA 100:: (proxied) → inkspace-sites → KV site:<name>  │ the sites
www.inkspace.app ────▶ │ inkspace-sites → 301 to inkspace.app                       │
status.inkspace.app ─▶ │ inkspace-status → D1 (half-hour totals, summary)           │
                       └────────────────────────────────────────────────────────────┘
```

## Sites (`sites/`)

- The API (`cloudflarePublisher` in `services/api/src/publishing/publish.ts`) builds a site,
  packs it into one bundle (`bundleSite` in `@ssb/deploy`) and sends
  `PUT https://inkspace-sites.<account>.workers.dev/sites/<name>` with
  `authorization: Bearer <DEPLOY_TOKEN>`. The Worker keeps it as one KV value, `site:<name>`.
  One value per site means one KV write per publish (the free plan allows 1,000 writes a day)
  and visitors never see half of an old version and half of a new one.
- The files are also kept on the server, so a site's own domain (`www.<own domain>`, which
  points at the server) is still served by the API. Own domains must not point at
  `<name>.inkspace.app`, which leads to this Worker: their `www` CNAME points at
  `domains.inkspace.app`, an A record for the server with the proxy off (grey cloud), named in
  the API's `SITES_CNAME_TARGET`.
- KV keeps values up to 25 MiB: a larger site is refused before it is sent.
- Changes reach every Cloudflare location within about a minute (KV and its `cacheTtl`).
- The API's settings: `SITES_CLOUDFLARE_URL` (the `workers.dev` address) and
  `SITES_CLOUDFLARE_TOKEN` (the Worker's `DEPLOY_TOKEN`). Without them the API serves the
  subdomains itself, as before.

## Status page (`status/`)

Every 5 minutes it asks the studio (`https://inkspace.app/`), the API (`/api/health`), the
runtime (`https://forms.inkspace.app/health`) and the sites Worker (`/health`, through a service
binding), and keeps the results in D1 (`schema.sql`): each service's last check in `latest`
(four rows), the totals of each half hour in `buckets` (8 days), and in `summary` what the page
shows, as JSON. The page shows the last check, 48 half-hour bars of the last day and the uptime of the last
day and week; `/api/status` gives the same as JSON. It runs on Cloudflare, so it still answers
when the server is down, and when D1 cannot be read it says so instead of failing.

D1 counts every row a query reads, index rows too, so:

- a visit reads only the one `summary` row (the page reloads itself every minute);
- a check adds itself to its half hour in `buckets` and replaces its row in `latest`, one row
  each, instead of counting anything again;
- making the summary reads the last week's half hours (at most 4 × 336 rows), about 400,000 rows
  a day in all.

D1 never runs `ANALYZE`, so SQLite plans without statistics and can pick an index that reads a
whole table. Until December 2026 every check was also kept in a `checks` table for 30 days, and
counting the current half hour from it read the whole table through its `(service, ts)` index:
about 34,000 rows every 5 minutes, 7 to 9 million a day, over the limit. `status.test.js` now
fails when any query scans a table. Tests: `pnpm test:scripts` (`status.test.js`, with the
schema on SQLite, also without statistics).

## Deploying

The `Deploy` workflow updates both Workers when `infra/cloudflare/` changes, if the repository
has a `CLOUDFLARE_API_TOKEN` secret (a token with _Workers Scripts: Edit_, _Workers Routes:
Edit_, _Workers KV Storage: Edit_ and _D1: Edit_ on the account and the zone). By hand:

```sh
npx wrangler@4 deploy --config infra/cloudflare/sites/wrangler.jsonc
# the status page's tables, before its Worker (safe to run again):
npx wrangler@4 d1 execute inkspace-status --remote --file infra/cloudflare/status/schema.sql
npx wrangler@4 deploy --config infra/cloudflare/status/wrangler.jsonc
# once, or to change it (then change SITES_CLOUDFLARE_TOKEN on the server to match):
npx wrangler@4 secret put DEPLOY_TOKEN --config infra/cloudflare/sites/wrangler.jsonc
```

## Limits of the free plan

- Workers: 100,000 requests a day for the whole account (sites and status page together).
- KV: 100,000 reads and 1,000 writes a day, 1 GB. Each publish is one write.
- D1: 5 GB, 5 million rows read and 100,000 written a day; the status page reads about 400,000
  and writes about 8,000 (indexes count too), plus one row read per visit.
- R2 would lift the write limit (and the 25 MiB per site). It needs to be turned on in the
  dashboard first.
