# @ssb/api

The REST API behind the studio: accounts, projects, pages, page versions. Fastify + Zod +
Drizzle on PostgreSQL. What it does and its rules: [SPEC.md](SPEC.md).

## Test accounts

`pnpm --filter @ssb/api db:seed` creates one account for every role. All three are members of
the demo project **Пекарна „Слънце“**:

| Role   | Email              | Password        | May                                     |
| ------ | ------------------ | --------------- | --------------------------------------- |
| owner  | `owner@primer.bg`  | `owner-parola`  | everything                              |
| editor | `editor@primer.bg` | `editor-parola` | read and change pages, restore versions |
| viewer | `viewer@primer.bg` | `viewer-parola` | only read                               |

These passwords are public, so the seed refuses to run when `NODE_ENV=production`.

## Run it

From the repository root, once:

```sh
cp .env.example .env              # then change the passwords in .env
docker compose up -d db           # PostgreSQL; `docker compose ps` shows it as healthy
pnpm --filter @ssb/api db:seed    # runs the migrations, then adds the test accounts
```

Then:

```sh
pnpm --filter @ssb/api dev        # http://127.0.0.1:3000/api, restarts on changes
```

- API documentation (generated from the Zod schemas): http://127.0.0.1:3000/api/docs
- The OpenAPI document itself: http://127.0.0.1:3000/api/openapi.json
- Health check: http://127.0.0.1:3000/api/health

Settings come from the root `.env` (variables already set in the environment win):
`DATABASE_URL`, `API_HOST` (default `127.0.0.1`), `API_PORT` (default `3000`), and
`NODE_ENV=production` for HTTPS-only cookies.

## Database

| Command                              | What it does                                                |
| ------------------------------------ | ----------------------------------------------------------- |
| `pnpm --filter @ssb/api db:migrate`  | Brings the database to the newest migration in `drizzle/`   |
| `pnpm --filter @ssb/api db:generate` | After changing `src/db/schema.ts`: writes the new migration |
| `pnpm --filter @ssb/api db:seed`     | Migrates, then creates or refreshes the test accounts       |

Commit the generated migration together with the schema change.

## Tests

```sh
pnpm --filter @ssb/api test
```

The tests use a real PostgreSQL database: `ssb_test` next to the development database `ssb`
(the name from `DATABASE_URL` plus `_test`). It is created and migrated automatically before the
tests and emptied before every test; the development data is never touched. The database must be
running (`docker compose up -d db`). Requests go through Fastify's `inject`, so no port is opened.
