# Editor icon sprite sheets and decor

The editor is a light studio frame with floating white panels and solid coral accents (no gradients) (`src/styles/editor-finish.css`).
Its icons sit on three surfaces: light grey tiles in the side rails, light tiles in the panels and
the solid coral chip of the chosen tool. Until the new sheets below arrive, the editor
shows the line icons and hides the older stationery pictures (`.editor .drawn-icon__picture`).

Every prompt below is complete on its own: copy one block, generate, and hand over the original
PNG. The background is pure chroma green (#00FF00), because the icons use coral, pink-adjacent
and gold tones that would bleed into a magenta key.

## Preparing the icons

1. Keep the original PNG (no JPEG, no screenshot). Split it on the exact 512 px cell boundaries.
2. Key out #00FF00 to alpha with colour decontamination on the edges (no green fringe).
3. Trim and centre each object on a 96 × 96 canvas with the same padding for all, and export a
   transparent WebP under the exact name given in the prompt into `src/art/icons/`.
4. Check each icon at 24 px on white (#FFFFFF), on a light tile (#F6F2EE) and on the
   coral chip (#FF5A5A). Regenerate a sheet with a merged, cropped or unclear cell rather than mixing in
   another style.
5. When every sheet is in, remove the two "Icons" rules in `editor-finish.css` so the editor uses
   the pictures again (the line icon stays for high contrast).

## 01 Modes (2 × 2)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 1024 × 1024 px, 2 columns × 2 rows.
Cells in order: 1 mode-blocks – three stacked rounded layout cards, the top one coral; 2 mode-sketch – a coral pencil drawing a small looping line; 3 mode-paint – a round brush with a gold paint swoosh; 4 mode-settings – three horizontal sliders with coral, amber and gold knobs.
```

## 02 Editor actions (4 × 3)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 2048 × 1536 px, 4 columns × 3 rows.
Cells in order: 1 editor-accessibility – a friendly round accessibility figure in a cream circle; 2 editor-add-block – a layout card with a big coral plus badge; 3 editor-assistant – a cute snail shell with a gold sparkle; 4 editor-describe – a speech bubble over a page outline; 5 editor-layers – three stacked tilted sheets; 6 editor-publish – a paper plane taking off from a web page; 7 editor-read-aloud – a page with sound waves; 8 editor-theme – a fan of colour swatches; 9 editor-time-machine – an hourglass with a circular back arrow; 10 editor-visitor – an eye over a browser window; 11 editor-voice – a microphone with two sound arcs; 12 empty cell.
```

## 03 Sketch (4 × 3)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 2048 × 1536 px, 4 columns × 3 rows.
Cells in order: 1 sketch-ai – a pencil with a gold four-point sparkle; 2 sketch-convert – a wobbly sketched box turning into neat layout cards with a small arrow; 3 sketch-eraser – a two-tone coral and cream eraser; 4 sketch-gesture – a curved motion stroke with an arrow tip; 5 sketch-hand – an open hand for panning; 6 sketch-legend – a small key card with three coloured shape samples; 7 sketch-live – a pencil with a pulsing coral dot; 8 sketch-palette – a tray of a circle, square and triangle; 9 sketch-pen – a sharpened pencil tip; 10 sketch-photo – an instant photo with a sun and hills; 11 sketch-select – a dashed selection frame with corner handles; 12 sketch-tremor – a shaky line becoming a smooth wave.
```

## 04 Paint tools (4 × 3)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 2048 × 1536 px, 4 columns × 3 rows.
Cells in order: 1 tool-brush – a round paintbrush with a coral tip; 2 tool-burst – a star-shaped paint splash; 3 tool-eraser – an eraser wiping a short stroke; 4 tool-eyedropper – an eyedropper with a gold drop; 5 tool-fill – a tipping paint bucket; 6 tool-hand – an open hand; 7 tool-line – a straight line between two round handles; 8 tool-particles – a scatter of coral, amber and gold dots; 9 tool-select – a dashed rectangle with a cursor arrow; 10 tool-shape – an overlapping circle, square and triangle; 11 tool-text – a capital-height text cursor beside two text lines (no real letters); 12 tool-voice – a microphone leaving a brush stroke.
```

## 05 Paint and brushes (4 × 3)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 2048 × 1536 px, 4 columns × 3 rows.
Cells in order: 1 paint-symmetry – two mirrored brush strokes around a dashed axis; 2 live-camera – a compact camera with a coral record dot; 3 live-microphone – a studio microphone; 4 live-mood – a smiling round face badge; 5 brush-brush – a soft round brush; 6 brush-calligraphy – a calligraphy nib with a thick-thin stroke; 7 brush-marker – a chisel marker; 8 brush-neon – a marker with a glowing gold stroke; 9 brush-pen – a ballpoint pen; 10 brush-pencil – a graphite pencil; 11 brush-spray – a spray can with a dot mist; 12 empty cell.
```

## 06 Hands (3 × 2)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 1536 × 1024 px, 3 columns × 2 rows.
Hands are simplified, friendly and skin-neutral (amber #FFA95A fill). Cells in order: 1 hand-pause – a raised open palm; 2 hand-pinch – thumb and index finger pinching; 3 hand-point – a pointing index finger; 4 hand-reach – a hand reaching forward; 5 hand-smooth – a hand drawing a smooth wave; 6 empty cell.
```

## 07 Dock (4 × 2)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 2048 × 1024 px, 4 columns × 2 rows.
Each icon is an app window outline with a coral side panel. Cells in order: 1 dock-all-left – both panels on the left; 2 dock-all-right – both panels on the right; 3 dock-closed – the panel folded to a thin strip; 4 dock-collapse – the panel sliding closed with an inward chevron; 5 dock-expand – the panel opening with an outward chevron; 6 dock-move – the panel with a two-way arrow across the window; 7 dock-open – the panel wide open; 8 dock-resize – a divider with a two-way horizontal arrow.
```

## 08 Devices and status (4 × 2)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 2048 × 1024 px, 4 columns × 2 rows.
Cells in order: 1 device-desktop – a desktop monitor showing a tiny coral layout; 2 device-tablet – a tablet; 3 device-phone – a phone; 4 save-saved – a page with a round check badge; 5 save-saving – a page with a circular progress ring; 6 undo – a thick curved arrow turning left; 7 redo – a thick curved arrow turning right; 8 empty cell.
```

## 09 Quick actions (2 × 2)

```text
Create a sprite sheet of modern app icons for "Sketchy", a playful but professional website builder where people sketch a page and it becomes a real site. Style: bold, rounded, flat vector icons in solid flat colours (no gradients, no colour blends), a confident hand-inked outline in warm dark brown #2A1205 (slightly imperfect, like a fine marker, a nod to sketching), and a thin cream #FFF8EC sticker keyline around every icon so it reads on a white tile, a light beige tile and a solid coral chip. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, with a small accent of ink blue #2F5BC4. Front view or a very slight 3/4 tilt, the same light from the top left, one tiny flat offset shadow in #2A1205 at 20 % under each icon. Every icon has the same optical size and line weight and stays recognisable at 24 px. No text, letters, numbers, logos, frames, cell borders, photorealism, glossy 3D, noise or textures. Layout: exactly one icon centred in each 512 × 512 px cell, row-major order, at least 80 px of empty space around each icon, nothing crossing into another cell. Background: one perfectly flat, fully opaque pure green RGB #00FF00 across the whole image, including gaps and empty cells; never use green inside an icon. Export a lossless PNG.
Canvas: 1024 × 1024 px, 2 columns × 2 rows.
Cells in order: 1 clear – an eraser sweeping a page clean with three motion lines; 2 zoom-fit – a page inside four corner brackets; 3 zoom-in – a magnifier with a plus; 4 zoom-out – a magnifier with a minus.
```

## Decor for the editor

Single illustrations, not sheets. Put the PNGs in `src/art/editor/` under the given names; each is
decoration only (`alt=""`), the text beside it carries the meaning.

### stage-empty.png – an empty sheet invites the first drawing

```text
A single spot illustration for the empty drawing sheet of "Sketchy", a modern website builder where a sketch becomes a real site. A hand holding a coral pencil draws a loose wireframe of a web page (a header bar, a picture box with a cross, three text lines); on the right half the same wireframe has already turned into a clean, colourful website card. Modern flat vector in solid flat colours (no gradients, no colour blends) with a confident hand-inked warm brown #2A1205 outline. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, small ink-blue #2F5BC4 accents. Friendly, energetic and professional, generous negative space, centred composition. No text, letters, logos, frames or photorealism. Canvas 1600 × 1200 px. Background: one perfectly flat, fully opaque pure green #00FF00 everywhere; never use green inside the illustration. Lossless PNG.
```

### convert-magic.png – while a sketch turns into blocks

```text
A single spot illustration for "Sketchy", a modern website builder: wobbly hand-drawn pencil boxes on the left lift off the paper and fly to the right, snapping into neat rounded layout cards, with small gold sparkles and motion arcs between them. Modern flat vector in solid flat colours (no gradients, no colour blends) with a confident hand-inked warm brown #2A1205 outline. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, small ink-blue #2F5BC4 accents. Dynamic, delightful, clean, wide composition with negative space. No text, letters, logos, frames or photorealism. Canvas 1800 × 900 px. Background: one perfectly flat, fully opaque pure green #00FF00 everywhere; never use green inside the illustration. Lossless PNG.
```

### publish-success.png – the site is online

```text
A single celebration illustration for "Sketchy", a modern website builder: a web page folded into a paper plane soars up and to the right out of a browser window, leaving a solid coral dotted trail with confetti made of tiny circles, squares and squiggles. Modern flat vector in solid flat colours (no gradients, no colour blends) with a confident hand-inked warm brown #2A1205 outline. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, small ink-blue #2F5BC4 accents. Joyful, premium and professional, centred with negative space. No text, letters, logos, frames or photorealism. Canvas 1600 × 1200 px. Background: one perfectly flat, fully opaque pure green #00FF00 everywhere; never use green inside the illustration. Lossless PNG.
```

### panel-pick-block.png – the settings panel before a block is chosen

```text
A small spot illustration for an empty settings panel in "Sketchy", a modern website builder: a cursor arrow clicks one of three stacked rounded layout cards; the clicked card glows with a coral outline and three small slider knobs pop out beside it. Modern flat vector in solid flat colours (no gradients, no colour blends) with a confident hand-inked warm brown #2A1205 outline. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, small ink-blue #2F5BC4 accents. Simple, readable at 200 px wide, centred. No text, letters, logos, frames or photorealism. Canvas 1024 × 1024 px. Background: one perfectly flat, fully opaque pure green #00FF00 everywhere; never use green inside the illustration. Lossless PNG.
```

### tour-welcome.png – the first tour step (attach `snail_avatar` as a reference)

```text
A single hero illustration for the welcome tour of "Sketchy", a modern website builder. Use the attached snail mascot exactly as the character reference (same face, shell and colours). The snail sits at a modern drawing tablet, holding a coral pencil with its antenna, and a glowing website card rises from the tablet screen with small gold sparkles. Modern flat vector in solid flat colours (no gradients, no colour blends) with a confident hand-inked warm brown #2A1205 outline. Palette only: coral #FF5A5A, tangerine #FF8B5A, amber #FFA95A, gold #FFD45A, cream #FFF8EC, warm ink #2A1205, small ink-blue #2F5BC4 accents, plus the mascot's own colours. Warm, inviting, professional, centred with negative space. No text, letters, logos, frames or photorealism. Canvas 1600 × 1200 px. Background: one perfectly flat, fully opaque pure green #00FF00 everywhere; never use green inside the illustration. Lossless PNG.
```
