# vision

## Purpose

Reads photos of paper sketches (A22). People who prefer pen and paper photograph their drawing;
this service finds the sheet, the lines on it and the marks they make, and returns them as
strokes in the sketch format of `packages/sketch`, so the studio runs them through the same
pipeline as drawings on the screen (A11–A14) and every improvement there helps photos too.
Python 3.12+ with FastAPI and OpenCV; no AI.

## Inputs

- `POST /photo`: multipart form, field `file`, a JPEG, PNG or WebP photo of at most 12 MB. The
  studio makes photos smaller first (at most 2400 px a side, turned the right way up).
- `GET /health`: nothing.
- Environment: `VISION_CORS_ORIGINS` – origins allowed to call from a browser, comma-separated
  (empty by default: only the API calls it).

## Outputs

- `200 { sketch, sheet: { found, corners }, marks }`:
  - `sketch`: `{ width: 1280, height: 1800, strokes, shapes: [] }`, the `Sketch` of
    packages/sketch. Each stroke is `{ id: "photo-<mark>-<stroke>", pointer: "pen", points }`
    with points `[x, y, t, pressure]` in sketch units (the sheet seen from above, 1280 units
    wide or 1800 high), at most 4 units apart, pressure 0.5. Times are made up so that the
    strokes of one mark follow each other (120 ms apart) and marks are 2 s apart: the
    pipeline's grouping (500 ms, 30 units) then keeps every mark together and the marks apart.
  - `sheet.found`: whether the edges of a sheet were found; `corners`: where, in the photo's
    pixels (top-left, top-right, bottom-right, bottom-left), or `null`.
  - `marks`: how many marks were found.
- Problems use the API's `Error` shape `{ code, message }`: `400 not_an_image`,
  `400 validation_failed` (no `file`), `413 too_large`, `415 unsupported_type`.
- `GET /health` → `{ "status": "ok" }` (also the Docker health check).
- `python -m vision photo.jpg [--picture out.png]` prints the same JSON and can draw what was
  found over the flat sheet.

## How it reads a photo

1. **The sheet** (`sheet.py`): on a blurred, smaller copy, bright areas are found at Otsu's
   threshold and at thresholds from 45 below to 20 above it (where light falls off across the
   sheet, its far side can be nearly as dark as the table). A closing fills the drawing's lines;
   the largest bright area's convex hull, made into four corners (Douglas–Peucker, else the
   smallest rectangle around it), is a candidate when it fills at least 90 % of them. The
   candidate whose weakest side is the clearest edge wins: along each side, the median of how
   much brighter it is 6 px inside than 6 px outside (a sheet cut short has a side inside the
   paper, paper leaking into the table a side on the table); below 1.04, or with all corners on
   the photo's edges, the photo shows only the sheet. A perspective transform makes it flat, one
   pixel per sketch unit; proportions within 8 % of A4 or Letter (either way up) are taken as
   exactly that paper.
2. **The ink** (`ink.py`): the paper's own brightness (a closing that removes thin dark marks,
   then a blur) divides the picture, which evens out shadows; an adaptive threshold (35 px,
   C = 10) marks what is darker than the paper around it, never what stays above 200 after the
   division; an opening drops specks, a closing joins small gaps; the sheet's border and pieces
   under 40 pixels are dropped.
3. **Lines** (`thinning.py`, `trace.py`): Zhang–Suen thinning makes every line one pixel wide.
   Junctions are where three or more lines cross a ring half a line width around a pixel (this
   also works where thinning leaves a crossing two pixels thick); the skeleton is followed from
   junctions and free ends, always onwards. Short branches from thinning are cut (shorter than
   2 line widths, or 4 at a junction of three), junctions a short piece apart become one, and at
   every junction the pieces that go on most straight – turning by at most 35°, measured 5 line
   widths along them, so a shaky line keeps its direction – are joined, so the two lines of an
   X cross instead of turning. Ends that nothing else meets and that are at most 2.5 line widths
   apart are one line broken by thinning, and are joined again.
4. **Marks** (`marks.py`): a piece of ink that encloses an area (a hole of at least 3 line
   widths across, and filled at least twice its ink) is a closed shape: one closed stroke along
   the middle of its line (the outer edge, half a line width in); the ink inside it, without a
   band along the outline, gives the marks drawn inside (the X of an image, even where it
   touches the corners). Any other piece is one mark of open strokes from its skeleton, without
   short fragments that only run alongside another stroke. Short level lines of similar length
   (at most 15 % longer than the distance between their ends, so a shaky line still counts and a
   zigzag does not) stacked at most 30 units apart (≡, a menu) are one mark.
5. **Strokes** (`strokes.py`): marks in reading order, points every 4 units (or only the corners
   of each line, for test set files), times as above.

## Depends on

- Python packages pinned in `requirements.txt` (runtime) and `requirements-test.txt` (tests),
  each published at least 14 days before it was chosen (`pip install --uploaded-prior-to P14D`):
  FastAPI (MIT), Starlette (BSD-3-Clause), Uvicorn (BSD-3-Clause), python-multipart
  (Apache-2.0), NumPy (BSD-3-Clause), OpenCV `opencv-python-headless` (Apache-2.0), Pydantic
  (MIT); for tests pytest (MIT) and httpx2 (BSD-3-Clause). All allowed with GPL v3.
- The output format of `packages/sketch` (`src/types.ts`); nothing at run time.
- Docker image `python:3.15.2-slim-trixie`; Docker Compose service `vision` (profile `vision`).

## Rules

- Deterministic: the same photo gives the same strokes (fixed start time, no randomness).
- No photo is stored; it is read in memory and forgotten.
- Reading takes about a second; it runs in a worker thread, so the service keeps answering.
- The service never decides what a mark means: that is the sketch pipeline's job (A13), the same
  for photos and for drawings on the screen.

## Done when

- `pytest` covers every step with drawings made by the program (`vision/synthetic.py`: lines on
  paper, photographed at an angle on a table, in uneven light, with noise and JPEG): the sheet's
  corners within 1.5 % of the truth, ink without shadows, the X as two crossing strokes, a box
  with a cross in it as a closed stroke and a cross, the menu sign as one mark, the HTTP answers
  and problems.
- The image builds and answers `/health` and `/photo` in CI.
- Photos of 20 paper sketches give sensible pages; the numbers are in docs/accuracy (photos are
  reported apart from drawings on the screen). With 20 photos made by the program (the synthetic
  pages on paper, `scripts/photo_test_set.py`): 96.7 % of the blocks right and 93.6 % tree
  similarity, against 97.3 % and 95.5 % for the same drawings on the screen.

## Scripts

- `scripts/photo_test_set.py pages.json out.json [--photos dir]`: the synthetic pages (from
  `pnpm --filter @ssb/sketch export-pages`) drawn on paper, photographed and read back, as a test
  set file of photos (`capture: "photo"`, `copyOf` the drawing on the screen).
- `scripts/photos_to_test_set.py --author p07 --out file.json photos…`: photos by a person as
  pages to label at the studio's /lab/label.

## Out of scope

- Handwriting recognition: words written on the sheet are lines like any other; the legend's
  signs (a zigzag for text) work best.
- Colours, and drawings on lined or squared paper (the lines of the paper become ink).
