# Sketch recognizer accuracy

How well the drawing-to-page pipeline works, in numbers (A21). The latest report is
[report.md](report.md), the chart [accuracy.svg](accuracy.svg); the nightly history is on the
`accuracy-history` branch (its `report.md` and `accuracy.svg` are updated every night by
`.github/workflows/accuracy.yml`, also in the job summary of each run).

## What is measured

| Measure           | Meaning                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Precision (shape) | Of the drawings the recognizer called a shape, how many were that shape.                                                                                                                     |
| Recall (shape)    | Of the drawings of a shape, how many it recognized.                                                                                                                                          |
| Confusion table   | For each drawn shape, what the recognizer saw: which shapes get mixed up.                                                                                                                    |
| Block accuracy    | Of the blocks a person expects on a page, how many came out with the right type, in the right reading order (longest common subsequence of the two reading orders).                          |
| Tree similarity   | 1 − tree edit distance / size of the larger tree: the fewest single-block insertions, deletions and relabellings that turn the produced tree into the expected one (Zhang and Shasha, 1989). |

The code is in `packages/sketch/src/evaluate` (`metrics.ts`, `report.ts`), with unit tests on
known cases.

## The test set

- **Synthetic starting set** (always included): 200 shapes, 25 of each kind at random sizes and
  proportions drawn by a "hand" that shakes up to 8 units, and 17 pages – the blog, two-column
  and palette fixtures – drawn with more and more shake from other starting points
  (`packages/sketch/src/evaluate/synthetic.ts`). It is deterministic, so a change in its numbers
  is a change in the recognizer.
- **Drawings by people** (`packages/sketch/test-set/*.json`): collected in the studio at
  `/lab/collect` (with consent, anonymous) and labelled at `/lab/label`. The plan asks for 100+
  drawings from different people, including, with consent, people with motor impairments. The
  report keeps their numbers apart from the synthetic ones.
- **Photos of paper sketches** (A22, `capture: "photo"`): pages drawn on paper, photographed and
  read by the vision service (`services/vision`), reported in their own section next to the same
  drawings made on the screen (`copyOf`). `test-set/photos-synthetic.json` has 20 of them made by
  the program: every hand-drawn synthetic page drawn with a pen on paper and photographed at an
  angle on a table, in uneven light, with noise and JPEG, each in its own conditions (pen 3–6
  px, light falling off by 15–45 %, corners moved by 3–9 % of the sheet). Photos by people come
  from `services/vision/scripts/photos_to_test_set.py` and are labelled at `/lab/label`.

- **With AI** (A23): every page drawn on the screen is drafted by the pipeline, improved by
  the AI (or, until B's model answers, by the stand-in rules of `standInImprovement`), checked
  with `checkImprovement` and measured again; the report puts both side by side and counts the
  refused answers.

## Run it

```sh
pnpm --filter @ssb/sketch evaluate                  # writes docs/accuracy/*, adds to its history
pnpm --filter @ssb/sketch evaluate --no-synthetic   # drawings by people only
pnpm --filter @ssb/sketch evaluate --out <dir> --history <file> --commit <sha>
pnpm --filter @ssb/sketch evaluate --ai none        # without the AI section
pnpm --filter @ssb/sketch evaluate --ai-url <url>   # with a real model (POST …/sketch/improve)
```

Commit the updated `docs/accuracy` files when the numbers belong in the documentation (for
example before the defence).

## Collecting drawings

1. Open `/lab/collect` on the device the person will draw on (a laptop with a mouse, a tablet
   with a pen or finger). Read the consent text together; nothing starts without it.
2. The person draws each of the 8 shapes twice and two pages from a short description. Every
   drawing can be skipped. Drawings stay in that browser until they are downloaded.
3. "Изтегли файла" saves the session as JSON. At `/lab/label` load the files, check every
   shape and page (the recognizer's guess is shown; correct what the person meant), and download
   the labelled set into `packages/sketch/test-set/`.
4. Run the evaluation and commit the files.

## Photographing drawings (A22)

1. Ask people to draw a page on paper with a dark pen, using the signs of "Как се рисува", and
   to photograph it from above on a darker table (or photograph it for them).
2. Turn the photos into a file to label (the author code is anonymous):
   `python services/vision/scripts/photos_to_test_set.py --author p07 --out photos-p07.json *.jpg`
3. At `/lab/label` load the file, write the outline of every page (or fill it in from what the
   program sees and correct it), and download the labelled file into `packages/sketch/test-set/`.
4. The synthetic photos are made again only when the vision pipeline changes:
   `pnpm --filter @ssb/sketch export-pages --out pages.json`, then in `services/vision`
   `python scripts/photo_test_set.py pages.json ../../packages/sketch/test-set/photos-synthetic.json`.
