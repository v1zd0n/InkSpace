# Pictures for the start page

The start page is set like an editorial: four chapters on one continuous canvas, from the paper of
a blueprint into the dark of the studio and back. Its pictures are in
`apps/studio/src/landing/media/`; the page takes the colour of each band from the edges of its
picture, so a picture only fits if its edges are flat and exactly the right colour.

| File            | Chapter                   | Top edge  | Bottom edge | Sides                        |
| --------------- | ------------------------- | --------- | ----------- | ---------------------------- |
| `blueprint.jpg` | 01 – under the title      | `#F5F6F0` | `#F5F6F0`   | `#F5F6F0`                    |
| `grid.jpg`      | 02 – from paper into dark | `#F5F6F0` | `#1C1C1C`   | paper, an edge, grey to dark |
| `studio.jpg`    | 03 – the editor           | `#1C1C1C` | `#1C1C1C`   | `#1C1C1C`                    |

`grid.jpg` turns from paper to dark halfway down (row 286 of 572): a thin light line, a dark line,
then a grey (`#666665`) that darkens to `#1C1C1C` at the bottom. The colours beside it on wide
screens are these edge colours (`.ed-split` in `landing.css`); a new version of the picture needs
its edges sampled again and that gradient updated.

## How to generate

- English prompts; no words or letters in the pictures (generators garble them, Cyrillic most of
  all – text belongs in the HTML). The few labels in the current pictures are decoration.
- 16:9, at least 2048 × 1152: the pictures are shown up to about 1200 px wide, twice that on sharp
  screens. The current ones are 1024 wide and a little soft on large screens.
- Flat edges with no vignette, no paper texture at the borders and no shadow, in exactly the
  colours of the table. Check them before use (the edge rows of the picture).
- Use a generator whose terms let you use the pictures in your own (GPL) project.

Shared style:

> Minimalist editorial technical illustration, flat vector look, thin precise 1px graphite lines,
> generous negative space, strict grid. Accents used sparingly and flat: coral red #FF5A5A,
> tangerine #FF8B5A, warm orange #FFA95A, golden yellow #FFD45A. No gradients, no glow, no 3D, no
> shadows, no texture, no vignette, no text, no logos, no watermark.

## Sharper versions of the three pictures

**`blueprint.jpg`** – 2048 × 1144

> {Shared style} A pencil blueprint of a single web page in the centre, occupying the middle third
> of the frame: a header bar with a small coral square, a wide hero box with an X, a row of colour
> marks, a grid of six card boxes with X's. Thin dimension lines with small tick marks around it.
> Background a perfectly flat off-white #F5F6F0 reaching every edge.

**`grid.jpg`** – 2048 × 1144

> {Shared style} Left: loose hand-drawn wireframe sketches of web pages with arrows and notes.
> Moving right they become precise layouts snapped onto column grids, with coral and orange
> guide lines. The upper half is flat off-white #F5F6F0, the lower half flat charcoal #1C1C1C,
> divided by one perfectly straight horizontal edge across the whole width; the lines continue
> across the edge, light on the dark. Both colours reach the side edges unchanged.

**`studio.jpg`** – 2048 × 1144

> {Shared style} A dark website editor seen straight on: a layers panel on the left with one row
> selected in coral, the page in the middle as a wireframe with one coral button, a settings
> panel on the right with small coral toggles. Thin dimension lines around the three panels.
> Background a perfectly flat charcoal #1C1C1C reaching every edge.

## A fourth picture (optional)

Chapter 04 goes from the dark back onto the paper; now the five templates stand across that edge
(drawn in CSS from the templates themselves). A picture could open the chapter instead:

**`output.jpg`** – 2048 × 1144

> {Shared style} The reverse of a transformation: a row of five finished, flat web pages in
> different calm palettes rising out of a grid, seen straight on, crisp and evenly spaced. The
> upper half is flat charcoal #1C1C1C, the lower half flat off-white #F5F6F0, divided by one
> perfectly straight horizontal edge across the whole width. Both colours reach the side edges
> unchanged.

Put the files in `apps/studio/src/landing/media/` under these names; a picture replaced with the
same name and edge colours needs nothing else changed.
