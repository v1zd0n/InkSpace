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
git clone https://github.com/v1zd0n/sketch-site-builder.git && cd sketch-site-builder
cp .env.example .env
```

In `.env`:

- Change `POSTGRES_PASSWORD` and `S3_SECRET_KEY` to long random values
  (`openssl rand -base64 24`). `DATABASE_URL` and `S3_ENDPOINT` are not used here: the
  services find each other by name.
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`: the Supabase project. They are built
  into the studio, so after changing them rebuild with `--build`.
- The "Production" part: `STUDIO_DOMAIN`, `SITES_DOMAIN`, `RUNTIME_DOMAIN` and `ACME_EMAIL`
  (Let's Encrypt writes there when a certificate has a problem). `SITES_IPV4` = the server's
  address, so owners of own domains also get an A record for the bare domain.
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
# 30 3 * * * cd /srv/sketch-site-builder && scripts/backup.sh >> backups/backup.log 2>&1
```

A backup on the same server is lost with the server, so copy them away every night, e.g. from
another computer (the ThinkCentre):

```sh
# 0 5 * * * rsync -a server:/srv/sketch-site-builder/backups/ ~/site-backups/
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
