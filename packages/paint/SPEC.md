# @ssb/paint

## Purpose

The drawing behind the editor's paint mode, where people paint pictures for their site (illustrations, logos, backgrounds, icons). It turns what a tool does into plain drawing instructions, so every tool is tested without a canvas, and holds the parts of painting that are pure logic: the paint bucket, selections, the history, the main colours and the words that describe a painting.

## Inputs

- Points of the painting in its own pixels (`{ x, y }`, 0, 0 at the top left), a pressure 0–1 for pens.
- `Paint`: `{ color: '#rrggbb', size: 1–80, opacity: 0–1 }`.
- `Pixels`: RGBA bytes as a canvas gives them (`ImageData` fits).
- A random number generator (`Math.random`, or `seededRandom(seed)` in tests).

## Outputs

- `PaintOp`: one drawing instruction – a stroke (points, width, colour, cap, dash, glow, closed), a fill, a dot or a text – each with how it is laid on what is there (`source-over`, `multiply`, `destination-out`). `applyOps(ctx, ops)` draws them on any 2D context; `mirrorOps(ops, width)` mirrors them for the symmetry mode.
- Brushes (`brushSegment`): seven styles – a soft round brush, a crisp pen (always well inked), a grainy pencil, a flat marker that darkens where it overlaps (multiply), a calligraphy nib whose width follows the direction (45°), a spray (more and bigger drops for a bigger nozzle) and a neon tube (a glow, the colour and a white middle). `pressureSize` (a pen's pressure from half to one and a half times the size), `eraserSegment`, `burstOps` (60 dots thrown around a point).
- Lines (`lineOps`): straight, wave (a whole number of half waves, so it starts and ends on the straight way), dashed, arrow and zigzag. Shapes (`shapePoints`, `shapeOps`): circle, rectangle, triangle, star, hexagon, pentagon, diamond, heart and a solid arrow, each inside the box between the two points (the arrow points from the first to the second), outlined or filled.
- `floodFill(pixels, x, y, rgb, tolerance, alpha)`: the paint bucket (scanline, 4-way, per-channel tolerance 32 with the alpha), filling also under the soft edge of a line so no light seam shows; `pixelAt`.
- Selections: `handlesOf`, `grabAt` (a handle within reach, the piece, or nothing), `dragBox` (move or resize from any handle, never below 8 px), `clampBox`, `placePasted` (a pasted picture fits 80 % of the painting, never enlarged).
- History of snapshots: `startSnapshots`, `pushSnapshot` (drops the oldest steps over a byte budget, always keeping one step back), `undoSnapshot`, `redoSnapshot`; `historyBudget` is 160 MB.
- `dominantColors(pixels, count)`: the main colours, most used first (16 steps a channel, near colours merged).
- Colours: `hexToRgb`, `rgbToHex`, `rgba`, `voiceTint` (bass warms, treble cools), `colorFamily` (black, white, grey, red, orange, yellow, green, teal, blue, purple, pink or brown, for the words of a description).
- Sizes: `canvasPresets` (large picture 1920 × 1080, wide 1600 × 900, banner 1600 × 500, square 1080, portrait 1080 × 1350, logo 512, icon 256), `clampSize` (64–2400 px a side), `fitScale`, `zoomSteps` and `nextPaintZoom`.
- Keyboard: `moveCursor` (arrows 10 px, Shift 50, Alt 1, kept on the painting), `regionOf` (a 3 × 3 grid, for saying where the cursor is).
- Live input (`live.ts`): `moodFromFace` (a mood – neutral, happy, sad, angry, surprised, focused – from MediaPipe's 52 face blendshapes, with weights that make up for their different ranges) and `steadyMood` (the mood seen most often lately); `gestureOf` (open hand, fist, peace sign, pointing finger from the hand's 21 landmarks: a finger is stretched when its tip is further from the wrist than its middle joint, so it holds with the hand turned); `palmSize`, `pinchRatio` (the pinch in sizes of the palm, in depth too), `pinchDown` with `PinchThresholds` and `pinchThresholdsFrom` (the edges of the pinch measured for one hand); `handHint` (too far, too near, at the edge of the picture); `OneEuroFilter.predict` (a little ahead of a fast hand); `fingerPoint` (the index fingertip on the painting, the mirrored camera turned back, a margin of the picture reaching the edges); `smoothPoint` (steadier lines for a shaky hand); `soundLevels` (low, middle and high loudness from an analyser's bins); `voiceStroke` (louder is thicker and stronger, nothing below 0.06) and `voiceBurst` (a burst on a loud sound, the next only after a pause); `moodColors`.
- `Swarm` (`swarm.ts`), the particle brush: particles gather around an anchor and move as the mood says (wave, fall, dart about, burst apart, circle); the hand's gesture scatters, tightens, splits or lines them up; the voice makes them restless and bigger; `dots()` is what they leave on the painting in a frame.
- Drawings (`drawings.ts`): a picture made of strokes that stays a thing of its own over the painting (what the assistant draws) until it is put into the pixels. `Drawing` = `{ id, name, style, box, rotation, strokes }`; a stroke is points on a 0–100 grid of its box (`parsePoints` reads `"12,40 15,38"`), one of the seven brushes, a colour, a width in grid units (0.3–8) and an optional fill of a closed stroke. Styles: `sketch`, `outline`, `illustration` or `custom` with the words people used. `drawingOps(drawing, progress)` draws it up to a number of strokes (2.5 = two and half of the third, for drawing it in front of people), rounding the corners of the lines (`strokeLine`) and with the same grain each time (seeded by its id); `drawingPen` is where the pen is. `moveDrawing`, `scaleDrawing` (around its middle, never under 24 px), `rotateDrawing`, `recolorDrawing` (fills take a light tint), `restyleDrawing`; `hitDrawing` (the topmost under a point, also turned), `drawingBounds`, `gridToCanvas`/`canvasToGrid`, `placeBox` (a new drawing at a named place – centre, top, bottom right … – a margin from the edges, within what is in view).
- `summarize(actions)` counts what a painting has (strokes, lines, shapes by kind, fills, bursts, pictures, texts, colours by use); `textOps` and `textSize` (four times the tool size, at least 16 px).

## Depends on

Nothing.

## Rules

- Pure functions over plain data: nothing here touches the DOM; the studio owns the canvases (`apps/studio/src/paint`).
- Never mutates its input, except `floodFill`, which fills the pixels it is given (and says how many).
- Every tool's output for the same input and seed is the same.

## Done when

- Every function above has unit tests: every brush, line and shape draws between its two points, shapes stay in their box, the bucket stops at a line and fills under its soft edge, the history keeps its budget, the main colours are ranked, colours get their family.

## Out of scope

`Drawing.image` optionally holds a painted bitmap (`dataUrl`, dimensions, prompt and model).
Geometry operations preserve this metadata; the Studio canvas decodes and renders it. Its detail
edits use an image model rather than pretending bitmap pixels are editable vector strokes.

- Canvases, pointer and keyboard handling, storage and uploading (the studio's paint mode).
