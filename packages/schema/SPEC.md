# @ssb/schema

## Purpose

Defines the page format: a tree of blocks that describes every page. Provides the 5 operations that change a page, each with its inverse for undo, plus validation and the design tokens.

## Inputs

- Pages, sites and operations as plain JSON (from the studio, the API, the AI assistant or the sketch recognizer).
- For `validate()` and `checkOp()`: a block registry (`BlockRegistryLike`) that knows each block type's props schema and allowed children. `@ssb/blocks` provides the real one.

## Outputs

- Types and Zod schemas: `Block`, `Page`, `Site`, `DesignTokens`, `Style`, `Operation`, `SiteOperation`, `TokensPatch`.
- `applyOp(page, op)` → `{ page, inverse }`: the new page and the operation that undoes it. `applyOps(page, ops)` for a batch.
- `applySiteOp(tokens, op)` → `{ tokens, inverse }` for site operations (`updateTokens`: a partial patch of colours, fonts, spacing and radii; the theme editor uses it). `applySiteOps` for a batch.
- `validate(page, registry)` → `{ ok: true, page } | { ok: false, issues }`.
- `checkOp(page, op, registry)` → `null` or the reason the operation is not allowed (for the editor, before it dispatches).
- Helpers: `findBlock`, `walk`, `outline`, `createBlockId`, token helpers (`tokenVar`, `parseTokenRef`).
- JSON Schema files in `dist/` (`pnpm --filter @ssb/schema build`), for the AI tools.

## The format

```
Site   { pages: Page[], tokens: DesignTokens, settings: { name, language } }
Page   { id, slug, title, seo: { title?, description?, image?, noindex? }, root: Block }
Block  { id, type, props, style: { base?, tablet?, mobile? }, children: Block[], meta? }
```

- `root` is always a block of type `page`.
- Block ids are unique in a page and safe as HTML ids and CSS class names: `^[a-z][a-z0-9-]{0,63}$`.
- `props` belong to the block type; `@ssb/blocks` defines and checks them.
- `meta` is editor-only information that visitors never see: `name` (layer name), `confidence` and `alternatives` (sketch recognizer), `source`.

### Breakpoints and style

- Three breakpoints: `base` (desktop, preview 1280 px), `tablet` (≤ 1024 px, preview 768 px), `mobile` (≤ 600 px, preview 390 px). Styles inherit base → tablet → mobile: a value set for `mobile` only applies to phones.
- Style values come from a fixed list, so no CSS can be injected: `color`, `backgroundColor` (token or `#rrggbb`), `fontFamily` (`token:heading` / `token:body`), `fontSize` (`sm`…`3xl`), `fontWeight`, `textAlign`, `padding`, `paddingBlock`, `paddingInline`, `gap` (spacing tokens), `borderRadius` (radius tokens), `maxWidth` (`narrow`…`full`), `span` (1–12 grid columns) and `hidden`.
- An empty breakpoint object is never stored; removing the last value removes the breakpoint.

### Design tokens

- Colours: `primary`, `secondary`, `background`, `text`, `accent` (`#rrggbb`).
- Fonts: `heading`, `body` (font ids from the font list in `@ssb/blocks`).
- Spacing: one `unit` in rem; `space-1` … `space-10` are fixed multiples of it.
- Radii: `sm`, `md`, `lg` in px.
- Blocks refer to tokens instead of raw values: `token:primary`, `token:space-4`, `token:radius-md`, `token:heading`.

### Operations

| Operation     | Fields                       | Inverse                                    |
| ------------- | ---------------------------- | ------------------------------------------ |
| `insert`      | `parentId`, `index`, `block` | `remove` of the inserted block             |
| `remove`      | `id`                         | `insert` of the removed block where it was |
| `move`        | `id`, `newParentId`, `index` | `move` back to the old parent and index    |
| `updateProps` | `id`, `patch`                | `updateProps` with the old values          |
| `updateStyle` | `id`, `breakpoint`, `patch`  | `updateStyle` with the old values          |
| `updateMeta`  | `id`, `patch`                | `updateMeta` with the old values           |

- The five page operations come from the plan; `updateMeta` changes only editor information (layer names, recognizer confidence), never what visitors see.
- `index` is the position in the target parent after the operation.
- In a `patch`, `null` removes a key (for styles: "go back to the inherited value").

## Rules

- Pure functions: pages are never changed in place; every operation returns a new page and shares unchanged blocks.
- `applyOp` checks structure only (ids exist, no cycles, indexes in range, no duplicate ids). Block rules (props, allowed children) are checked by `validate()` and `checkOp()` with a registry.
- Applying all inverses in reverse order gives back exactly the original page (property test with fast-check).
- Invalid operations throw `OperationError` with a `code`; they never return a broken page.
- No dependency on `@ssb/blocks` (blocks depends on schema, not the other way round).

## Done when

- Types and Zod schemas for blocks, pages, sites and tokens, with tests.
- Each operation has a test for its result and a test that its inverse restores the page.
- A property test applies 100 random operations, then all inverses, and gets the original page back.
- `validate()` reports unknown types, invalid props, children that are not allowed, duplicate ids and a wrong root.
- `pnpm --filter @ssb/schema build` writes JSON Schema files to `dist/`.
- README shows one example of each operation.

## Out of scope

- Block definitions, HTML rendering and CSS: `@ssb/blocks`.
- Storing pages and history: `services/api`.
- The undo stack itself: the studio (A8) keeps the `{ op, inverse }` pairs.
