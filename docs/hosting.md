# Hosting

The whole app on one server with Docker: the studio, the API, the runtime of published sites
(contact forms, visits), the database, the picture storage, and every published site, all over
HTTPS. `docker-compose.prod.yml` starts it; only ports 80 and 443 are open.

```
                 ┌──────────────────────── web (Caddy, HTTPS) ────────────────────────┐
browser ──443──▶ │ studio.example.bg      → the studio's files; /api, /media → api    │
                 │ forms.example.bg       → api:3002 (runtime: forms, visits)         │
                 │ *.sites.example.bg,    → api:3000, which serves the site's files   │
                 │ www.<own domain>         (certificate made on the first visit)     │
                 └────────────────────────────────────────────────────────────────────┘
                   api ──▶ db (PostgreSQL)   api ──▶ storage (pictures)   api ──▶ /srv/sites
                   api ──▶ agent (the snail: chat, a site from an idea, pictures)
```

## AWS and Cloudflare (inkspace.app)

This is how `inkspace.app` runs. It is the setup below on the cheapest AWS server that fits it,
with Cloudflare in front:

- **AWS Lightsail** `small_3_0` in Frankfurt (`eu-central-1`): 2 GB of memory, 2 vCPUs, a 60 GB
  disk, 3 TB of traffic and an IPv4 address included, for $12 a month. One instance, a static
  IP (free while attached) and its own firewall (22, 80, 443): no VPC, NAT gateway, load
  balancer or managed database to pay for. Ubuntu 24.04 with Docker, 2 GB of swap, and a
  `deploy` user that can only use Docker.
- **Cloudflare** proxies `inkspace.app` (the studio, `/api`, `/media`) and `forms.inkspace.app`
  (the runtime) to the server with TLS mode _Full (strict)_. Caddy shows Cloudflare its Origin
  certificate (`EDGE_TLS=tls_origin`, the files in `ORIGIN_CERT_DIR`) and takes the visitor's
  address from `CF-Connecting-IP`, but only from Cloudflare's addresses.
- **The published sites** (`<name>.inkspace.app`) are on Cloudflare, not on the server: the
  `inkspace-sites` Worker serves them from Workers KV (`infra/cloudflare/README.md`). The server
  keeps a copy only for own domains, which still point at it and get their certificates from
  Let's Encrypt. They reach it through `domains.inkspace.app`, a DNS-only record (no proxy) for
  the static IP: the `www` CNAME of every own domain points there (`SITES_CNAME_TARGET`).
- **The status page** is a Worker of its own at `https://status.inkspace.app/`.

### Updating: the Deploy workflow

Every push to `main` runs `.github/workflows/deploy.yml`: it builds the `api`, `web` and
`agent` images, pushes them to `ghcr.io/v1zd0n/inkspace-<name>` (tagged with the commit and
`latest`), then over SSH as `deploy` updates `/srv/inkspace` to that commit, pulls the images
and restarts with `docker compose ... up -d --wait`, and checks that the studio and the API
answer. Nothing is built on the server. `main` only changes through pull requests
(`.github/rulesets/protect-main.json`).

The repository's secrets: `DEPLOY_HOST` (the static IP), `DEPLOY_SSH_KEY` (the `deploy` user's
private key), `DEPLOY_KNOWN_HOSTS` (the server's `ssh-keyscan` line), `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` (built into the studio), and optionally `CLOUDFLARE_API_TOKEN`
(updates the Workers). The registry token is the job's own and is not kept on the server.

On the server, `/srv/inkspace/.env` is a link to `/home/deploy/inkspace.env` (outside the
checkout, so `git reset` never touches it) with the settings of step 2 plus `EDGE_TLS`,
`ORIGIN_CERT_DIR`, `SITES_CLOUDFLARE_URL` and `SITES_CLOUDFLARE_TOKEN`. To look around:

```sh
ssh deploy@<static IP>
cd /srv/inkspace && docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f api
```

### Working from another computer

Nothing about the hosting lives only on one computer: the settings are in `/home/deploy` on the
server, the deploy secrets in the repository's `production` environment, and the Workers on
Cloudflare. A new computer needs only its own logins:

- **GitHub:** `gh auth login`.
- **The server:** an SSH key in `/home/deploy/.ssh/authorized_keys`. Without one, open the
  instance in the Lightsail console (Connect using SSH, as `ubuntu`) and add the new public key
  with `sudo tee -a /home/deploy/.ssh/authorized_keys`.
- **AWS:** an IAM user (not the account's root keys) with Lightsail access, only to change the
  instance itself (size, firewall, static IP).
- **Cloudflare:** the dashboard, or an API token for `wrangler` (see
  `infra/cloudflare/README.md`).

### Still to do

- **Supabase:** in the project's dashboard, Authentication → URL Configuration, set the Site
  URL to `https://inkspace.app` and add `https://inkspace.app/**` to the Redirect URLs
  (`supabase/README.md`). Until then, Google and GitHub sign-in do not come back to the studio.
- **Optional:** a `CLOUDFLARE_API_TOKEN` secret, so the Deploy workflow updates the Workers
  when `infra/cloudflare/` changes. Without it that step skips itself and the Workers are
  updated by hand.

### Known issues

- **CI on `main` fails, independent of the hosting.** The "Browser tests with axe" job fails in
  the assistant's tests (`e2e/assistant.spec.ts`, `e2e/assistant-image.spec.ts`) and
  `e2e/dock.spec.ts`, and "Format, lint, typecheck, test, build" fails in `@ssb/agent`'s
  `src/site/server.test.ts` ("the picture never came", a timing-dependent test). It has
  failed on every run since 26 November 2026. When Turbo stops at that failure, the packages
  after it (`@ssb/api` among them) are not tested, so a green run of those is not proof.
- **Until CI passes, a pull request merges only with the admin bypass**
  (`gh pr merge <n> --merge --admin`): the ruleset requires those checks. The Deploy workflow
  does not depend on CI, so a merged pull request still goes online.
- **Free plan limits** of the sites on Cloudflare (about 1,000 publishes a day, 25 MiB per
  site): `infra/cloudflare/README.md`.

## What you need

- A server with a public IPv4 address, ports 80 and 443 open, and Docker with Compose
  (`docker compose version`). 2 GB of memory is enough. On Fedora, Podman works too
  (`podman compose`).
- A domain, e.g. `example.bg`, whose DNS you can change.
- A Supabase project for accounts (free plan; `supabase/README.md` sets it up): its URL and
  publishable key.

## 1. DNS records

Point these names at the server's address (`203.0.113.10` here):

| Type | Name                 | Value          | For                                   |
| ---- | -------------------- | -------------- | ------------------------------------- |
| A    | `studio.example.bg`  | `203.0.113.10` | the studio                            |
| A    | `forms.example.bg`   | `203.0.113.10` | contact forms and visits of the sites |
| A    | `*.sites.example.bg` | `203.0.113.10` | every published site                  |

People's own domains need no change here: the Management tab tells each owner which records
to add, and the site is served once the check finds them.

## 2. Settings

```sh
git clone https://github.com/v1zd0n/InkSpace.git /srv/inkspace && cd /srv/inkspace
cp .env.example .env
```

In `.env`:

- Change `POSTGRES_PASSWORD` and `S3_SECRET_KEY` to long random values
  (`openssl rand -base64 24`). `DATABASE_URL` and `S3_ENDPOINT` are not used here: the
  services find each other by name.
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`: the Supabase project. They are built
  into the studio, so after changing them rebuild with `--build`.
- The studio's `sitemap.xml` and link previews use `https://<STUDIO_DOMAIN>`, also built in
  (`VITE_PUBLIC_URL`; the Deploy workflow sets `https://inkspace.app`).
- The "Production" part: `STUDIO_DOMAIN`, `SITES_DOMAIN`, `RUNTIME_DOMAIN` and `ACME_EMAIL`
  (Let's Encrypt writes there when a certificate has a problem). `SITES_IPV4` = the server's
  address, so owners of own domains also get an A record for the bare domain.
  `SITES_CNAME_TARGET` = a name that leads straight to the server, which own domains' `www`
  points at. It is needed when the subdomains are on Cloudflare (`SITES_CLOUDFLARE_URL`), since a
  subdomain then leads to the sites Worker, which serves only our own names.
- Email: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `MAIL_FROM` of any SMTP
  provider (Brevo and Mailjet have free plans; with Gmail use an app password). Contact form
  messages and team invitations are sent with it; without it they are only written to the log.
- Optional: `FEEDBACK_EMAIL` (where accessibility reports go), `TURNSTILE_SECRET` (spam
  protection of contact forms).
- The snail (the AI assistant): `GROQ_API_KEY` (https://console.groq.com/keys, free plan) for
  the chat and a whole site from an idea, and `HORDE_API_KEY` (https://aihorde.net/register) for
  the pictures it paints. Without them the studio works and the snail says it is not connected.
- Leave `SUPABASE_STAND_IN` and `VITE_REAL_API` off: they are for development, and the API
  refuses to start with the stand-in in production.

## 3. Start

```sh
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps          # db, storage, api, agent, web: healthy
```

The first build takes a few minutes. The API brings the database to the latest migration each
time it starts. Then open `https://studio.example.bg`, register, make a site and publish it:
it is at `https://<name>.sites.example.bg/` (the first visit of a site waits a second or two
while its certificate is made).

To read photos of paper sketches as well, add `--profile vision` to both commands.

The snail's server (`agent`) has no port or name of its own outside. The studio's requests to
it go through the API (`/api/projects/<id>/assistant/...`), which checks the session and the
role, adds the open page and counts the requests (20 per account in a minute), so nobody
else can use up the free keys. Only `/__assistant/status` (whether it is connected) goes to it
straight.

## Trying it on one computer

The same setup runs on a computer with Docker, under `*.localhost` names (they always reach the
computer itself). Put the settings in a file of their own, so `pnpm dev` keeps using `.env`:

```sh
cp .env .env.docker
# in .env.docker:
#   STUDIO_DOMAIN=studio.localhost  SITES_DOMAIN=sites.localhost  RUNTIME_DOMAIN=forms.localhost
#   ACME_EMAIL=admin@example.com    CERT_ISSUER=internal
#   VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY of a Supabase project (to sign in)
docker compose --env-file .env.docker -f docker-compose.prod.yml up -d --build
```

Then open `https://studio.localhost`. `CERT_ISSUER=internal` makes Caddy sign the certificates
itself, since no public authority signs `.localhost` names, so the browser warns once
(Advanced → Accept). On a real server leave `CERT_ISSUER` out: certificates come from Let's
Encrypt.

## Updating

```sh
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

Published sites, accounts, pictures and certificates are kept: they live in the named volumes
(`db-data`, `storage-data`, `sites-data`, `caddy-data`).

## Backups

`scripts/backup.sh` saves the database (accounts, projects, pages with all their versions,
posts, messages), the pictures and the published sites into one dated folder under `backups/`,
checks that no part is empty, and removes backups older than 14 days (`KEEP_DAYS`).

```sh
scripts/backup.sh                     # now, into ./backups/<date>/
crontab -e                            # every night at 3:30:
# 30 3 * * * cd /srv/inkspace && scripts/backup.sh >> backups/backup.log 2>&1
```

A backup on the same server is lost with the server, so copy them away every night, e.g. from
another computer (the ThinkCentre):

```sh
# 0 5 * * * rsync -a server:/srv/inkspace/backups/ ~/site-backups/
```

Restoring a backup (`B=backups/<date>`), with the app stopped except the database:

```sh
docker compose -f docker-compose.prod.yml stop api web
gzip -dc $B/db.sql.gz | docker compose -f docker-compose.prod.yml exec -T db \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
for v in storage-data sites-data; do
  docker run --rm -v sketch-site-builder-prod_$v:/data -v "$PWD/$B":/in:ro alpine \
    sh -c "rm -rf /data/* && tar xzf /in/$v.tgz -C /data"
done
docker compose -f docker-compose.prod.yml up -d
```

The dump goes into an empty database (a new server, or after `docker compose down -v`).
Published sites can also be made again from the database: publishing a site rebuilds it.

## When something is wrong

- `docker compose -f docker-compose.prod.yml logs -f api` (or `web`, `agent`) shows what happens.
- The snail says it is not connected: `GROQ_API_KEY` is missing or wrong, or the `agent`
  service is not running (`... ps`). Why a picture failed is in the `agent` log.
- No certificate: the name's DNS record does not point at the server yet, or port 80/443 is
  closed. Caddy retries by itself.
- A site's page says "Not one of our sites" or has no certificate: the site was never
  published, or its own domain is not active yet (Management tab → Domain → check).
- Signing in fails: the Supabase URL or key is wrong, or the studio was not rebuilt after
  changing them; in the Supabase project, add `https://studio.example.bg` to the allowed
  redirect addresses (Google and GitHub sign-in).

## Not done yet

- The other AI helpers (a picture's description, punctuation of dictated text, improving a
  drawn page, a page described in natural words) still answer with fixed rules.
