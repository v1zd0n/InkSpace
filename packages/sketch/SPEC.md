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
- Later: primitives with confidence and alternatives (A12), block candidates (A13), and insert operations from `@ssb/schema` for a new page (A14).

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
- A12–A14: see the plan; each adds its own section here.

## Out of scope

- The canvas UI, its texts and its keyboard handling (apps/studio, `src/sketch`).
- Photos of paper sketches (services/vision, later).
