# API contract changes

What changed in `docs/api/openapi.yaml`, newest first. Student B reviews each change before
`services/api` implements it; the studio's mock implements every change already.

## 0.3.0-draft (A9, theme editor) - needs review by B

- `Site` has a new required field `version` (integer, from 0). It grows with every saved batch of
  site operations, separately from the page versions.
- New endpoint `POST /projects/{projectId}/site/operations` with `{ baseVersion, operations }`.
  `operations` are `SiteOperation`s from `@ssb/schema` (so far only `updateTokens`, a partial
  patch of colours, fonts, spacing and radii). Same rules as page operations: applied in order
  with `applySiteOp`, all or nothing, `200 { version }`, `400 invalid_operations`,
  `409 version_conflict` with `currentVersion`.
- Questions for B:
  - Should site settings (name, language) also change through site operations later
    (`updateSettings`)? The format allows adding it.
  - Storage: the site version can live next to the tokens in the projects table.

## 0.2.0-draft (Phase 0, step 0.11)

- Projects (list, create, open), the site (settings, tokens, pages), loading a page, saving page
  operations with a version check, publishing.

## 0.1.0-draft (A1)

- Session: register, log in, log out, current user.
