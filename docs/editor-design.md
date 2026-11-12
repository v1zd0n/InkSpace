# Editor visual rules

The editor is a work surface. Its layout keeps the page or drawing central while the
studio's illustrated icons, warm paper and snail provide its identity. These rules
apply to the studio shell; the website inside the preview keeps its own theme.

## Surfaces and spacing

- Use a quiet warm grey canvas (`--editor-canvas`) and paper panels (`--editor-panel`).
  A subtle dot grid belongs only behind the work, never under labels or inputs.
- Use a 4 px spacing rhythm: 8 px between controls, 12 px inside panels, 20 px across
  the top bar. Corners are 10 px for controls and 12 px for panels.
- Use soft borders to divide regions. Interactive controls use `--color-border`,
  which has sufficient contrast. Use one coral accent for selected and primary actions.
- Keep shadows soft. Avoid rotated labels, heavy outlines and hard shadows inside
  the editor. Keep the illustrated mode icons and assistant.

## Text and interaction

- Control and field-label text stays at least 13 px, including the small editor size.
  Panel headings stay at least 14 px; the project title at least 16 px. Smaller text
  is reserved for supporting captions.
- Main buttons, tabs, navigation and inputs keep at least 44 px height. Large-target
  preferences raise this to at least 48 px. Zoom and the readable-font preference
  continue to apply.
- Name controls in Bulgarian and English through the existing translation files.
  Icons are decorative when a label already gives the control's name.
- Preserve visible keyboard focus, screen-reader announcements, high contrast,
  forced system colours and reduced motion. Colour must not be the only state cue.

## Layout and persistence

- The top bar separates project navigation and workspace choices from editing actions.
  On a phone it wraps into rows and the panels follow the canvas vertically.
- A new side panel takes 30% of the workspace. Existing saved panel positions,
  widths and folding remain intact. Dragging or keyboard resizing still works.
- **Compact:** one panel on the right; keeps the current editing mode.
- **For a site:** blocks left (22%), settings right (24%); opens blocks mode.
- **For drawing:** tools left (28%), settings folded on the right; opens painting.
- Applying a preset is explicit and saved in `ssb.editor.dock`. It never creates a
  page operation, changes the site's theme or adds an undo step.
- **Focus** temporarily hides side panels without unmounting engines, portals or
  form controls. Shift+F toggles it; Escape restores panels. Shortcuts do not
  intercept typing or open dialogs. Focus is not persisted and preserves the
  selected panel layout. Opening a tool or the assistant reveals its panel.

## Implementation and checks

`apps/studio/src/styles/editor-shell.css` defines the shell rules after the atelier
styles and before accessibility overrides. `WorkspaceControls.tsx` and `dockStore.ts`
own the layout choices and focus view. Extend these rules for future editor features
instead of styling each panel independently.

Verify new shell changes on desktop and phone, with keyboard input and an axe scan.
Cover saved-layout compatibility and painting state preservation when changing
workspace behaviour. Keep generated screenshots and local test artifacts untracked.
