# Dev log

Newest first. 2-3 lines per finished task: what, decisions, what was hard.

## 2026-10-11

- After Phase 1: Node 24 pinned for the project (pnpm downloads it), a licence check in CI, the ruleset for main as a file, a changelog of the API draft for B. "Add block" library, a notice for conflicts with changes from another tab (keep mine on the new version, or discard), focus kept inside dialogs, a touch-drag test and accessibility-tree snapshots, and a manual screen reader checklist.
- Found while testing two tabs: the mock API kept its data per tab; it now reads the shared storage on every request, like one server.
- A9 Theme editor: a "Site theme" tab with four ready-made themes (classic, high contrast, calm, nature), the five colours with the colour picker and their contrast, a readable list of every colour pair, six self-hosted web fonts with Cyrillic, spacing and corners. Tokens belong to the site, so the page format got a site operation (updateTokens) with its inverse, the API draft a site version and an endpoint for site operations, and the store and autosave a second channel for them.
- Hard: the sandboxed preview may not load fonts from the studio (CORS), so the studio loads the files and sends them as data: URLs. Bonus: with lang="bg" Lora shows the Bulgarian letter forms.

## 2026-10-10

- A8 Undo, redo and autosave: undo steps from operations and their inverses, with typing in one field (and one slider or colour drag) grouped into one step; Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z, toolbar buttons and announcements. Autosave sends the pending operations 2 s after the last change with their base version, mirrors them to IndexedDB at once and waits while offline; a tab closed without a connection gets its changes back the next time. A fast-check test undoes random operations and gets the same page back.
- Hard: the mock API runs inside the page, so "offline" in the browser never fails a request; autosave asks navigator.onLine first and also treats a failed request as offline.
- A7 Responsive views: the preview lays the page out at the device's real width (1280, 768 or 390 px) and scales the frame down to fit, so the site's media queries match the device. Style fields of the tablet and phone views say where an inherited value comes from, their empty choice names it, and "Върни наследеното" removes the view's own value.
- Hard: a 1 px frame border made the page 1278 px wide, one pixel off every breakpoint check; the frame now has an outline instead.
- A6 Moving blocks: drag and drop with dnd-kit in the layers tree and over the preview (the preview reports where its blocks are, and the studio lays drop boxes over the frame), with drop lines, boxes and a dashed red box plus an explanation where a block may not go. Without dragging: Alt + arrows in the tree, "move up/down" buttons and a "Move to…" dialog that lists only allowed places. Every move is one undoable move operation; dnd-kit's announcements are in Bulgarian.
- Found and fixed a bug from 0.9: the base `a { color }` rule beat the zero-specificity button styles, so primary buttons had blue text on a blue background. Element defaults are now inside :where() too.
- Hard: dragging over an iframe. Pointer events inside the frame never reach the studio, so while dragging a transparent layer covers the frame and holds the drop boxes.
- A5 Colour picker: theme colours first, then recent colours, then an own colour with the react-colorful picker area and synced hex, RGB and HSL fields, plus the eyedropper where the browser has it. Text and background colours show their contrast in words, and "Fix the contrast" moves the lightness until AA passes while the hue stays. The contrast math lives in packages/a11y and is tested with known pairs.
- Hard: react-colorful names its sliders in English and reads the old keyCode of key events; the picker renames the sliders after every render, and the unit test sends keyCode itself (Playwright checks the real keys).
- A4 Properties panel: the right panel builds the settings of the selected block from its Zod schema and its list of styles: text fields, text areas, selects, number fields with sliders, switches, theme tokens, colours and fieldsets, in the groups Content, Style (for the current view) and Advanced. Every change is one updateProps, updateStyle or updateMeta operation; invalid values stay in the field with an error linked by aria-describedby. A block can ask for a custom control by name.
- Hard: Zod 4 keeps `.describe()` and `.meta()` on the outer schema, so the panel reads them before it unwraps `.optional()`; token fields are found by asking the schema which token references it accepts.
- A3 Layers tree: WAI-ARIA tree of the page's blocks with full keyboard support (arrows, Home/End, Enter, Delete with a confirmation dialog, F2 to rename), each item read as a sentence, selection and hover shared with the preview. announce() in packages/a11y says every selection, deletion and rename.
- Hard: jsx-a11y strict does not accept the tree roles on ul/li, so the tree is built from div elements; nested items needed event delegation on the tree so clicks and keys are not handled twice.
- A2 Live preview: the editor loads the site and the page into its store; the page is rendered by @ssb/blocks into a sandboxed iframe (srcdoc), with a small bridge script that reports hover and click and draws the selection outline with the block's name. Later changes go in as messages, so the frame keeps its scroll position.
- Hard: a cold dev server plus two parallel browsers made the first e2e requests fail; the dev server now warms up its entry files and Playwright opens the studio once before the tests.
- 0.11 API contract: the OpenAPI draft now also covers creating a project, the site (settings, tokens, pages), loading a page, saving operations with a version check, and publishing. The studio's typed client and the MSW mock implement all of it; the mock applies and validates operations like the real API will. Waiting for B's review.
- 0.10 Fixtures: five sample pages (empty, blog, portfolio, small business, edge cases). html-validate found that phone numbers in buttons could break across lines; they now use non-breaking spaces.
- 0.9 First blocks (packages/blocks): defineBlock, a registry generated from src/blocks/, one renderer and one CSS generator for both the preview and the published site, accessibility rules; blocks page, section, columns, column, heading, text, image, button, spacer and footer, each tested for valid HTML (html-validate), escaping and its rules.
- Hard: CSS specificity (type styles in :where so block styles win) and columns on phones, which must stack even when desktop spans are set.
- 0.8 Page format (packages/schema): Zod schemas for blocks, pages, sites, styles and design tokens; the five operations plus updateMeta, each returning its inverse; validate() and checkOp() against a block registry; findBlock, walk, outline; JSON Schema in dist/. A fast-check test undoes 100 random operations and gets the same page back.
- Hard: exact undo. An empty style breakpoint or empty meta must never be stored, otherwise undo gives back an equal-looking but different page.
- 0.7 Local services: Docker Compose with PostgreSQL 18 + pgvector and RustFS as S3 storage, because MinIO no longer publishes images.
- A1 Studio shell: routes for login, registration, projects, editor, management and wizard; editor frame (top bar, blocks panel, preview, settings); i18next (bg default, en); Zustand stores; typed API client from a first OpenAPI draft (docs/api/openapi.yaml) with MSW mocks; skip link, landmarks, focus on the h1 after every navigation. Playwright + axe scan of every route: no violations.
- Decided: auth checks as React Router middleware; happy-dom instead of jsdom for unit tests; ESLint blocks literal UI text.
- Hard: brand-new library versions (MSW 3 renamed `onUnhandledRequest`, jest-dom types needed vitest inside the studio) and pnpm refusing packages published the same day.

## 2026-10-09

- Repository created, docs/layout.md and docs/tooling.md written, scaffold PR opened.
