# Editor icon sprite sheets

The editor uses 74 individual 96 × 96 WebP icons. `DrawnIcon` resolves each file by name and keeps
a line icon for high contrast. Generate the **nine small sheets below**, then provide the original
PNG files. The sheets are source material; they are not loaded by the app at runtime.

## Prompt shared by all nine sheets

Copy this prompt and append the grid size and ordered icon list from one row of the table:

> Create one sprite sheet of distinct interface icons for the Sketchy creative website editor.
> Match the attached Sketchy designer-desk landing page: tactile miniature stationery and studio
> objects, restrained three-quarter/top-down perspective, crisp graphite outlines (#2A2522), cream
> paper (#FFF8EC), coral (#FF5A5A), cutting-mat green (#1E5A46), with small gold and pencil-blue
> accents. Warm, modern, professional and lively. Make each silhouette clear at 24 px, with
> identical scale, lighting and visual weight. Place exactly one icon centered in each equal square
> cell, in the specified row-major order, leaving at least 80 px clear space around it in its
> 512 × 512 px cell. Use a **single perfectly flat, fully opaque RGB #FF00FF background** across the
> entire image, including the gaps between icons. Every background pixel must be exactly #FF00FF:
> no gradient, texture, lighting, transparency, noise, vignette, visible cell border or drop shadow.
> Do not use magenta or pink anywhere inside the icons. Do not add captions, letters, numbers,
> logos, duplicates or cropped objects. Keep every icon entirely inside its own cell. If a cell is
> marked empty, leave it as pure #FF00FF. Export as a lossless PNG. The attached landing page is the
> primary style reference; an older magenta icon image may guide silhouettes only.

**Grid dimensions:** 4 × 3 → 2048 × 1536 px; 4 × 2 → 2048 × 1024 px; 3 × 2 → 1536 × 1024 px;
2 × 2 → 1024 × 1024 px. Each semicolon in the table starts a new row. `—` is an empty cell.

| Sheet                 | Grid  | Ordered icons and intended objects                                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01 Modes              | 2 × 2 | `mode-blocks` stacked layout cards, `mode-sketch` coral pencil; `mode-paint` brush and palette, `mode-settings` adjustment sliders                                                                                                                                                                                                                                                                                             |
| 02 Editor actions     | 4 × 3 | `editor-accessibility` accessible person on a card, `editor-add-block` card with plus, `editor-assistant` friendly studio helper, `editor-describe` annotated notebook; `editor-layers` stacked sheets, `editor-publish` paper plane leaving a finished page, `editor-read-aloud` speaking page, `editor-theme` colour swatches; `editor-time-machine` hourglass, `editor-visitor` eye over page, `editor-voice` microphone, — |
| 03 Sketch             | 4 × 3 | `sketch-ai` sparkling pencil, `sketch-convert` sketch becoming layout cards, `sketch-eraser` eraser, `sketch-gesture` curved gesture stroke; `sketch-hand` open hand for panning, `sketch-legend` illustrated key card, `sketch-live` pencil with live spark, `sketch-palette` shape palette; `sketch-pen` sharpened pencil, `sketch-photo` polaroid, `sketch-select` selection frame, `sketch-tremor` smoothed wavy line      |
| 04 Paint tools        | 4 × 3 | `tool-brush` paintbrush, `tool-burst` paint burst, `tool-eraser` eraser, `tool-eyedropper` eyedropper; `tool-fill` paint bucket, `tool-hand` panning hand, `tool-line` ruler with line, `tool-particles` scattered paint dots; `tool-select` selection frame, `tool-shape` geometric shapes, `tool-text` type on paper, `tool-voice` microphone with brush stroke                                                              |
| 05 Paint and brushes  | 4 × 3 | `paint-symmetry` mirrored brush strokes, `live-camera` camera, `live-microphone` microphone, `live-mood` expressive face badge; `brush-brush` round brush, `brush-calligraphy` calligraphy nib, `brush-marker` broad marker, `brush-neon` luminous marker; `brush-pen` ink pen, `brush-pencil` graphite pencil, `brush-spray` spray can, —                                                                                     |
| 06 Hands              | 3 × 2 | `hand-pause` raised stop hand, `hand-pinch` pinching fingers, `hand-point` pointing finger; `hand-reach` reaching hand, `hand-smooth` steady drawing hand, —                                                                                                                                                                                                                                                                   |
| 07 Dock               | 4 × 2 | `dock-all-left` panels left of page, `dock-all-right` panels right of page, `dock-closed` folded panel, `dock-collapse` folding panel; `dock-expand` opening panel, `dock-move` panel moving across page, `dock-open` open panel, `dock-resize` adjustable divider                                                                                                                                                             |
| 08 Devices and status | 4 × 2 | `device-desktop` desktop screen, `device-tablet` tablet, `device-phone` phone, `save-saved` paper with check; `save-saving` paper with progress ring, `undo` curved backward arrow, `redo` curved forward arrow, —                                                                                                                                                                                                             |
| 09 Quick actions      | 2 × 2 | `clear` eraser clearing paper, `zoom-fit` page fitting a frame; `zoom-in` magnifier with plus, `zoom-out` magnifier with minus                                                                                                                                                                                                                                                                                                 |

## Preparing the icons

Use the original PNG, not a compressed JPEG or a screenshot. Split it on the exact 512 px cell
boundaries. Replace the solid #FF00FF backdrop with alpha, including colour decontamination on
anti-aliased edges so no magenta fringe remains. Trim and center each object uniformly in a
96 × 96 canvas, then export as transparent WebP under the exact filename shown above. Check the
icons on both cream and deep-green surfaces at their actual 24 px display size. Retain the current
WebP for any cell that is merged, unclear, off-grid or cropped; regenerate that sheet instead of
silently substituting a different icon.
