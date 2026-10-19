# @ssb/sketch

## Purpose

Turns hand-drawn strokes into page structure. It holds the sketch format the drawing canvas captures (A10), cleans up strokes (A11), recognizes shapes with $P and ShortStraw (A12), applies meaning rules (A13) and infers the layout with XY-cut (A14). Framework-free TypeScript: the studio draws the canvas UI with it, and services/vision can reuse it later.

## Inputs

- A `Sketch` (`src/types.ts`), checked with `sketchSchema` when it comes from storage:
  - `width` × `height` in sketch units. The width is 1280, a desktop page, so widths map straight to the 12-column grid; the height is 1800.
  - `strokes`: `{ id, pointer: 'mouse' | 'touch' | 'pen', points: [x, y, t, pressure][] }`. `t` is milliseconds since 1970 (so strokes of different sessions keep their order and gaps), `pressure` is 0–1 (mouse and touch report 0.5).
  - `shapes`: perfect shapes from the shape palette, `{ id, kind, x, y, width, height }` with `kind` one of `box`, `image`, `heading`, `text`, `button`, `circle`, `video`, `menu`. They skip recognition but go through meaning and layout like drawn shapes.

## Outputs

- Canvas model (A10): `strokeOutline()` (perfect-freehand outline, smoother with tremor tolerance) and `outlineToPath()` (SVG path data for `Path2D`); `eraseAt()`; `placeShape()`, `moveShape()`, `resizeShape()`, `fitBox()`, `shapeParts()` (how each palette shape is drawn); `startHistory()`, `commit()`, `undo()`, `redo()`; zoom steps (`nextZoom()`, `viewScale()`); `sketchSummary()` (what is on the sheet and where, for the text description).
- Stroke cleanup and grouping (A11, `preprocess.ts`): `resample()` puts points at equal distances (4 units) so fast and slow drawing compare; `cleanStroke()` also smooths with a moving average (radius 2 points, 5 with tremor tolerance); `removeNoise()` drops strokes shorter than 8 units (14 with tremor); `groupStrokes()` makes glyphs: a stroke joins an earlier glyph when it starts at most 500 ms after one of its strokes ends and comes within 30 units of it; `preprocess()` does all of it.
- Synthetic shapes (`synthetic.ts`): rectangles (one stroke or four sides), lines, X, zigzags, circles, triangles, checks and menus drawn by a seeded "hand" with noise and timing, for tests and the recognizer's starting templates.
- Shape recognition (A12, `src/recognize`): `createRecognizer(templates)` returns `recognize(glyph)` and `recognizeStrokes(strokes)`, each giving a `Primitive`: `{ kind, box, confidence, alternatives, strokeIds }` with `kind` one of `rectangle`, `circle`, `line`, `triangle`, `x`, `zigzag`, `check`, `hamburger`, a confidence from 0 to 1 and the next two kinds with their scores.
  - `$P` (`dollarP.ts`): the glyph is resampled to 32 points over all its strokes, scaled so its larger side is 1 and centred; greedy point matching against every template, from every √n-th start point in both directions, gives the cloud distance; the score is 1 / distance (1 up to distance 1).
  - ShortStraw (`shortStraw.ts`): corners where the straw (distance between the points 3 steps before and after) is below 95 % of the median, plus the paper's two clean-up passes.
  - Features (`features.ts`): closedness, circle fit (variation of the distance from the middle after squaring the box), proportions, straight pieces, corner angles, straightness and direction of each stroke; `geometryScores()` turns them into a score per kind with rules such as "closed, 4 pieces, angles near 90°".
  - Combined score per kind: 55 % of its $P score (relative to the best kind) + 45 % of its geometry score. Confidence = the winner's score × (0.6 + 0.4 × how clearly it beats the runner-up, full at a lead of 0.25).
  - `defaultTemplates()`: shapes drawn by the program in the proportions people use; `samplesToTemplates()` adds recorded drawings; `measureAccuracy()` counts right answers per kind and the mistakes.
- Meaning (A13, `src/meaning`): `interpret(marks, registry, sheet)` gives `{ candidates, ignored }`. A candidate is `{ id, type, box, confidence, alternatives, marks }` in reading order. The rules are the `sketch` signatures of the block definitions in `@ssb/blocks`: shape, the marks inside (`contains`, only when every mark inside is of that kind), proportions (`wide` ≥ 2:1, `tall` ≥ 1:1.5, `square`), size (`small` ≤ 30 % × 20 % of the sheet width, `large` ≥ 60 % wide or 20 % of its area), place (`top`/`bottom`: within 15 % of the drawn height) and `fullWidth` (≥ 75 % of the sheet); each misfit halves the score (0.4 for place), and the score is multiplied by the recognizer's confidence. Below 0.15 a mark is ignored. A short flat line is a `thick-line`, a flat line right under a zigzag an `underline` (one heading with it). `paletteMarks()` turns palette shapes into marks with full confidence. Relations: `isInside` (90 % of the area), `overlaps`, `isAbove`, `isLeftOf`, `sharesSpan`, `isAligned`, `isSameSize`, `gapBetween`.
- Layout (A14, `src/layout`): `xyCut()` splits boxes at empty bands, rows first, then columns, recursively (overlaps up to 12 units still count as a gap; boxes that really overlap stay in reading order). `buildLayout(candidates, width)` nests candidates in the smallest drawn section or footer that holds them, puts the first menu first and footers last, gathers loose content of consecutive rows into sections, turns side-by-side groups into `columns` with spans from `columnSpans()` (each column's share of the drawn widths, rounded to add up to 12), aligns headings and text from their margins (`alignmentIn()`), snaps column gaps and section padding to the nearest spacing token, adds a spacer for empty bands of 120 units or more, makes the first heading level 1 and the rest level 2, and writes `{ source: 'sketch', confidence, alternatives }` into each block's meta. `replaceOperations(page, blocks)` removes the page's blocks and inserts the new ones in one list. `sketchToPage(sketch, { registry, recognizer, tremor })` runs A11–A14.

- Test set and accuracy (A21, `src/evaluate`): `testSetFileSchema` (shape drawings with the kind they are meant to be, page drawings with the blocks a person expects, each marked `person` or `synthetic` with an anonymous author code), `mergeTestSets()`, `outlineToText()`/`textToOutline()` (an outline of block types, one per line, two spaces per level – the labelling page edits it); `shapeMetrics()` (precision, recall, F1 per kind and the confusion table), `treeEditDistance()` (Zhang–Shasha, unit costs), `treeSimilarity()` (1 − distance / larger tree), `correctBlocks()` (longest common subsequence of the reading orders), `pageMetrics()`; `syntheticTestSet()` (200 shapes and 17 pages drawn by the synthetic hand, deterministic); `evaluate()` runs the recognizer and `sketchToPage` over a set, keeping people's drawings apart; `markdownReport()`, `historyChart()` (an accessible SVG line chart) and `addToHistory()`. `pnpm --filter @ssb/sketch evaluate` (`scripts/evaluate.ts`) reads `test-set/*.json`, adds the synthetic set and writes `docs/accuracy`; `.github/workflows/accuracy.yml` runs it every night and keeps the history on the `accuracy-history` branch.
- Photos of paper sketches (A22): a test set item may say `capture: 'photo'` (drawn on paper, photographed and read by `services/vision`) and `copyOf` (the id of the same drawing on the screen). `evaluate()` keeps photographed pages apart: `pages.all` and `pages.people` are drawings on the screen, `pages.photos` has the photos (all, by people) and the drawings they are copies of, and the Markdown report has a section for them. `pnpm --filter @ssb/sketch export-pages` (`scripts/export-pages.ts`) writes the synthetic pages for `services/vision/scripts/photo_test_set.py`; `blogSketch()` is exported as a sample drawing (the studio's mock answers it for a photo).

## Depends on

- `perfect-freehand` (MIT) for stroke outlines, `zod` for the format.
- From A13: `@ssb/blocks` (sketch signatures of the blocks); from A14: `@ssb/schema` (blocks and operations).

## Rules

- Pure functions over plain data: nothing here touches the DOM, so every step is tested with synthetic strokes.
- Never mutates its input. `eraseAt()` returns the same sketch object when nothing was erased, so callers can skip an undo step.
- Shapes stay inside the sheet and are never smaller than `minShapeSize` (16 units), so they stay visible and can be grabbed.
- History keeps at most `historyLimit` (100) steps; changes with the same group in a row (one shape moved key by key, one eraser drag) are one step.
- Zoom steps: 50 %, 75 %, 100 % (the whole width fits), 125 %, 150 %, 200 %, 300 %, 400 %.

## Done when

- A10: drawing works with mouse, touch and pen; a full sketch can be made with the keyboard only through the shape palette; every function above has unit tests.
- A11: the synthetic tests pass (a box of four sides and an X are one glyph each, an X added later is its own glyph, shapes far apart stay apart, taps are dropped, shaky lines get steadier); the studio's "Оцвети групите" view shows each glyph in its own colour.
- A12: every kind is recognized when drawn cleanly and with a shaky hand (three seeds each); a box of four sides is a rectangle; baseline accuracy on 160 random synthetic drawings (random sizes and proportions, up to 5 units of shake) is 95 % (test threshold 90 %). Real drawings are measured with the studio's template recorder.
- A13: a table-driven test builds marks for every signature of every block and checks the block wins; a box with a picture and text is a section, handwriting with a line under it is one heading, and every palette shape becomes the block of its legend symbol. The studio's legend lists the same signatures.
- A14: snapshot tests on three fixture sketches (a hand-drawn blog page, a palette-only page, two columns with a centred title) give sensible trees; every result is a valid page whose only accessibility errors are what people fill in afterwards (picture descriptions, button addresses); the operations can be undone to the old page.

- A21: the metrics are unit-tested on hand-checked cases (tree edit distances, precision and recall of a known confusion); the clean fixture pages score 100 % block accuracy and tree similarity; the report and the chart are written by `pnpm --filter @ssb/sketch evaluate` and every night in CI.

## Out of scope

- The canvas UI, its texts and its keyboard handling (apps/studio, `src/sketch`).
- Photos of paper sketches (services/vision, later).
