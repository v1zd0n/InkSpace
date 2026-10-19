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

## Run it

```sh
pnpm --filter @ssb/sketch evaluate                  # writes docs/accuracy/*, adds to its history
pnpm --filter @ssb/sketch evaluate --no-synthetic   # drawings by people only
pnpm --filter @ssb/sketch evaluate --out <dir> --history <file> --commit <sha>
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
