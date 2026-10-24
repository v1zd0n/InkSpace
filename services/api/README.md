# @ssb/api

The REST API behind the studio: accounts, projects, pages, page versions, pictures. Fastify + Zod +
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
docker compose up -d db storage   # PostgreSQL and the file storage; `docker compose ps` shows them healthy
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
`DATABASE_URL`, `API_HOST` (default `127.0.0.1`), `API_PORT` (default `3000`),
`NODE_ENV=production` for HTTPS-only cookies, and the file storage: `S3_ENDPOINT` (default
`http://127.0.0.1:9000`), `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET` (default `ssb-assets`,
created on the first upload), `S3_REGION` (default `us-east-1`).

Use `127.0.0.1` rather than `localhost` in `S3_ENDPOINT`: on Windows, `localhost` can reach
another program that also uses port 9000 (e.g. a torrent client's web page).

## Try an upload

Log in as the editor, then send a picture (`curl` keeps the session cookie in `cookies.txt`):

```sh
curl -c cookies.txt -H 'content-type: application/json'   -d '{"email":"editor@primer.bg","password":"editor-parola"}' http://127.0.0.1:3000/api/auth/login
curl -b cookies.txt http://127.0.0.1:3000/api/projects          # copy the project id
curl -b cookies.txt -F file=@photo.jpg http://127.0.0.1:3000/api/projects/<project id>/media
```

The answer has the picture's `url` (open `http://127.0.0.1:3000<url>`) and its smaller versions.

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
(the name from `DATABASE_URL` plus `_test`). Uploaded files go to memory in the tests, so the
file storage does not need to run. It is created and migrated automatically before the
tests and emptied before every test; the development data is never touched. The database must be
running (`docker compose up -d db`). Requests go through Fastify's `inject`, so no port is opened.
