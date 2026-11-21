# Editor icon sheets

The editor uses 74 individual 96 × 96 transparent WebP icons. `DrawnIcon` resolves each file by
name and keeps a line icon as a high-contrast fallback. Replace those WebP files only after the
corresponding generated sheet has been inspected at 24 px. No sheet is required at runtime.

Use the landing page as the primary style reference: small crafted stationery and studio objects,
graphite outlines (`#2A2522`), cream paper (`#FFF8EC`), coral (`#FF5A5A`), deep green (`#1E5A46`),
and restrained gold and blue accents. Keep identical scale and lighting. Request an alpha-transparent
PNG with one centered icon in every equal cell, in the order below. No text, labels, visible grid,
tiles, background, duplicate icons or shadows crossing cell boundaries. The old magenta icon sheet
is useful for silhouette ideas only; its background and palette should not be copied.

| Sheet             | Grid  | Row-major cells; `—` means empty                                                                                                                                                                                                                                                   |
| ----------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Modes and actions | 4 × 4 | `mode-blocks`, `mode-sketch`, `mode-paint`, `mode-settings`; `editor-accessibility`, `editor-add-block`, `editor-assistant`, `editor-describe`; `editor-layers`, `editor-publish`, `editor-read-aloud`, `editor-theme`; `editor-time-machine`, `editor-visitor`, `editor-voice`, — |
| Sketch            | 4 × 3 | `sketch-ai`, `sketch-convert`, `sketch-eraser`, `sketch-gesture`; `sketch-hand`, `sketch-legend`, `sketch-live`, `sketch-palette`; `sketch-pen`, `sketch-photo`, `sketch-select`, `sketch-tremor`                                                                                  |
| Painting          | 4 × 4 | `tool-brush`, `tool-burst`, `tool-eraser`, `tool-eyedropper`; `tool-fill`, `tool-hand`, `tool-line`, `tool-particles`; `tool-select`, `tool-shape`, `tool-text`, `tool-voice`; `paint-symmetry`, `live-camera`, `live-microphone`, `live-mood`                                     |
| Brushes and hands | 4 × 3 | `brush-brush`, `brush-calligraphy`, `brush-marker`, `brush-neon`; `brush-pen`, `brush-pencil`, `brush-spray`, `hand-pause`; `hand-pinch`, `hand-point`, `hand-reach`, `hand-smooth`                                                                                                |
| Panels and status | 4 × 4 | `dock-all-left`, `dock-all-right`, `dock-closed`, `dock-collapse`; `dock-expand`, `dock-move`, `dock-open`, `dock-resize`; `device-desktop`, `device-tablet`, `device-phone`, `save-saved`; `save-saving`, `undo`, `redo`, —                                                       |
| Quick actions     | 2 × 2 | `clear`, `zoom-fit`; `zoom-in`, `zoom-out`                                                                                                                                                                                                                                         |

For 4-column sheets use 512 × 512 px per cell, so a 4 × 4 sheet is 2048 × 2048 px and a
4 × 3 sheet is 2048 × 1536 px. The 2 × 2 sheet is 1024 × 1024 px. Cut each cell without its
neighbors, trim transparent outer space uniformly, center in a 96 × 96 canvas and export as WebP
with alpha. Check the icons on cream and deep-green backgrounds, including at their actual 24 px
display size. Missing or unsuitable icons should retain their existing WebP until a good replacement
is available.
