# Cloudflare

Two Workers on the `inkspace.app` zone. They are plain ES modules with no dependencies, so they
need no build.

| Worker            | Where                                                | What                                                        |
| ----------------- | ---------------------------------------------------- | ----------------------------------------------------------- |
| `inkspace-sites`  | route `*.inkspace.app/*`, and its `workers.dev` name | every published site; the API deploys to it                 |
| `inkspace-status` | custom domain `status.inkspace.app`                  | the status page, checking the services every 5 minutes (D1) |

```
                       ┌── Cloudflare (proxy, TLS) ─────────────────────────────────┐
inkspace.app ────────▶ │ A 63.188.207.113 (proxied) ───────────────▶ AWS Lightsail  │ studio, /api, /media
forms.inkspace.app ──▶ │ A 63.188.207.113 (proxied), no Worker ────▶ AWS Lightsail  │ forms, visits
<name>.inkspace.app ─▶ │ *  AAAA 100:: (proxied) → inkspace-sites → KV site:<name>  │ the sites
www.inkspace.app ────▶ │ inkspace-sites → 301 to inkspace.app                       │
status.inkspace.app ─▶ │ inkspace-status → D1 checks                                │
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
  points at the server) is still served by the API.
- KV keeps values up to 25 MiB: a larger site is refused before it is sent.
- Changes reach every Cloudflare location within about a minute (KV and its `cacheTtl`).
- The API's settings: `SITES_CLOUDFLARE_URL` (the `workers.dev` address) and
  `SITES_CLOUDFLARE_TOKEN` (the Worker's `DEPLOY_TOKEN`). Without them the API serves the
  subdomains itself, as before.

## Status page (`status/`)

Every 5 minutes it asks the studio (`https://inkspace.app/`), the API (`/api/health`), the
runtime (`https://forms.inkspace.app/health`) and the sites Worker (`/health`, through a service
binding), and writes one row per service into D1 (`schema.sql`), kept for 30 days. The page
shows the last check, 48 half-hour bars of the last day and the uptime of the last day and week.
`/api/status` gives the same as JSON. It runs on Cloudflare, so it still answers when the server
is down.

## Deploying

The `Deploy` workflow updates both Workers when `infra/cloudflare/` changes, if the repository
has a `CLOUDFLARE_API_TOKEN` secret (a token with _Workers Scripts: Edit_, _Workers Routes:
Edit_, _Workers KV Storage: Edit_ and _D1: Edit_ on the account and the zone). By hand:

```sh
npx wrangler@4 deploy --config infra/cloudflare/sites/wrangler.jsonc
npx wrangler@4 deploy --config infra/cloudflare/status/wrangler.jsonc
# once, or to change it (then change SITES_CLOUDFLARE_TOKEN on the server to match):
npx wrangler@4 secret put DEPLOY_TOKEN --config infra/cloudflare/sites/wrangler.jsonc
```

## Limits of the free plan

- Workers: 100,000 requests a day for the whole account (sites and status page together).
- KV: 100,000 reads and 1,000 writes a day, 1 GB. Each publish is one write.
- D1: 5 GB, 5 million rows read and 100,000 written a day; the status page writes about 1,150.
- R2 would lift the write limit (and the 25 MiB per site). It needs to be turned on in the
  dashboard first.
