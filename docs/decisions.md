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
- 2026-10-10 - Zod 4 for the page format; JSON Schema from Zod's own toJSONSchema - zod-to-json-schema only supports Zod 3.
- 2026-10-10 - A sixth operation, updateMeta, next to the five page operations - renaming a layer (A3) and confirming a recognized block (A15) must be undoable too, without touching what visitors see.
- 2026-10-10 - Breakpoints desktop first: tablet ≤ 1024 px, mobile ≤ 600 px (previews 1280 / 768 / 390 px) - plain max-width media queries give the base → tablet → mobile inheritance for free.
- 2026-10-10 - Style values only from a fixed list (tokens, fixed scales, #rrggbb) - a page can never inject CSS into the published site.
- 2026-10-10 - Block registry generated from src/blocks/ by a script on install and before build, typecheck and test; the generated file is not committed - no shared list file, so adding a block never conflicts.
- 2026-10-10 - Classes t-<type> and b-<id>; type CSS inside :where() - styles set on one block always win over the type's defaults.
- 2026-10-10 - Column spans do not carry over to phones: columns stack unless a phone span is set - the one exception to base → tablet → mobile, because half-width columns are unreadable at 390 px.
- 2026-10-10 - allowedChildren may name a category (@content) - a new content block is allowed in sections, columns and footers without editing them.
- 2026-10-10 - html-validate (MIT) in the block tests - "renders valid HTML" is checked by a real HTML5 validator, not by eye.
- 2026-10-10 - Fixture pages live in packages/schema/fixtures and are exported as @ssb/schema/fixtures - tests, mocks and the studio share the same five pages.
- 2026-10-10 - In the OpenAPI contract, pages, tokens and operations are plain objects; both sides check them with @ssb/schema - one source of truth for the page format.
- 2026-10-10 - Every page has a version; saving operations needs the version they were made on (409 on mismatch) - two tabs or two people never overwrite each other silently.
- 2026-10-10 - Live preview in an iframe with srcdoc and sandbox="allow-scripts" (no allow-same-origin) - the site's CSS stays apart from the studio's, and the page cannot touch the studio's session.
- 2026-10-10 - Preview updates as postMessage (new body + CSS) instead of a new srcdoc - the frame never reloads, so the scroll position stays while editing.
- 2026-10-10 - The editor route does not revalidate after unrelated actions - reloading the page from the API would throw away changes that are not saved yet.
- 2026-10-10 - The layers tree uses role="tree"/"treeitem"/"group" on div elements - jsx-a11y strict refuses interactive roles on ul/li, and the project does not switch its rules off.
- 2026-10-10 - Selection is announced from one place (a store subscription in the editor) - selecting in the tree or in the preview always says the same sentence.
- 2026-10-10 - Confirmations use the native modal <dialog> - focus is kept inside and Escape works without extra code.
- 2026-10-10 - The properties panel is generated from the Zod schemas, with `.meta({ control })` and `.meta({ group })` hints and a registry for custom controls - a new block needs no panel code, and the rare special case still has a way out.
- 2026-10-10 - Block definitions list the style properties they offer (`styles`) - a spacer should not offer a font size; the panel only shows settings that change something.
- 2026-10-10 - Invalid values are never applied: they stay in the field with an error and the page keeps the last valid value - the preview and the saved page are always valid, and nobody loses what they typed.
- 2026-10-10 - Booleans are native checkboxes with role="switch" - screen readers say on and off, and Space works without extra code.
- 2026-10-10 - A style value equal to the inherited one is not stored - pages stay small, and a later change to the desktop value still reaches the other views.
