# Decisions

One line per decision: date - decision - why.

- 2026-10-09 - Private repo until the regional round, then public - protect the idea during the competition.
- 2026-10-09 - Node 24 LTS - Node 22 reaches end of life in April 2027, before the national round.
- 2026-10-10 - Studio routing with React Router 8 in data mode (loaders, actions, middleware) - login checks and data loading sit next to the routes, no extra data library.
- 2026-10-10 - Typed API client generated from OpenAPI (openapi-typescript + openapi-fetch); first draft in docs/api/openapi.yaml until B reviews it and moves it into services/api - one contract for both sides.
- 2026-10-10 - MSW 3 mock API shared by `pnpm dev` and the tests - the studio can be built and tested before services/api exists.
- 2026-10-10 - Zustand for the session and the open project - small, and usable outside React (route loaders and actions).
- 2026-10-10 - happy-dom instead of jsdom for studio unit tests - with jsdom the suite timed out on Windows; happy-dom runs it about 3x faster.
- 2026-10-10 - @axe-core/playwright (MPL-2.0) as a dev dependency - MPL-2.0 is GPL-compatible and the package never ships in the app.
- 2026-10-10 - eslint-plugin-i18next blocks literal UI text in the studio - the "text only through translation keys" rule is checked on every commit.
- 2026-10-10 - RustFS instead of MinIO for local file storage - MinIO no longer publishes Docker images; RustFS is S3-compatible, Apache-2.0 and uses the same ports.
- 2026-10-10 - PostgreSQL 18 with pgvector 0.8 (pgvector/pgvector image) - one database for data and for the assistant's embeddings.
