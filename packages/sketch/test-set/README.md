# Sketch test set

Drawings by people for the accuracy report (A21). Each `*.json` file here is one collection
session (`/lab/collect` in the studio, labelled at `/lab/label`), in this form:

```json
{
  "version": 1,
  "shapes": [
    {
      "id": "2026-11-03-p07-rectangle-1",
      "source": "person",
      "author": "p07",
      "device": "mouse",
      "tremor": false,
      "recordedAt": "2026-11-03T10:15:00.000Z",
      "kind": "rectangle",
      "strokes": [
        [
          { "x": 10, "y": 12 },
          { "x": 220, "y": 14 }
        ]
      ]
    }
  ],
  "pages": [
    {
      "id": "2026-11-03-p07-blog",
      "source": "person",
      "author": "p07",
      "sketch": { "width": 1280, "height": 1800, "strokes": [], "shapes": [] },
      "expected": [{ "type": "section", "children": [{ "type": "heading" }] }]
    }
  ]
}
```

- `kind` is one of `rectangle`, `circle`, `line`, `triangle`, `x`, `zigzag`, `check`,
  `hamburger`; `expected` uses the block types of `@ssb/blocks`.
- `author` is an anonymous code (p01, p02, …). Never put names, emails or other personal data
  here: the drawings and labels are all this repository keeps, and only with the person's
  consent (docs/user-testing/consent.md).
- Ids must be unique across all files; the session date and the author code in the id keep
  them so.
- The synthetic starting set is not stored here: the evaluation draws it each time
  (`packages/sketch/src/evaluate/synthetic.ts`).
- Pages drawn on paper and photographed (A22) have `"capture": "photo"`; a photo of a drawing
  that is also in the set says which with `"copyOf"`. `photos-synthetic.json` holds 20 such
  pages made by the program from the synthetic pages (docs/accuracy/README.md tells how to make
  it again); it is written one page per line and Prettier leaves these files as written.

Run the evaluation with `pnpm --filter @ssb/sketch evaluate` (docs/accuracy/README.md).
