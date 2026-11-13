# Editing library and saved site versions

`Ctrl+K` (`Cmd+K` on Mac) opens action search. It finds pages, text and labels on the current
page, insertion commands and the image/section/version libraries. Arrow keys move through results,
Enter executes, and Escape closes. Page navigation saves pending edits first.

Select bitmap artwork and choose **Repair transparency** to erase or restore pixels locally.
The checkerboard shows alpha; zoom and brush diameter are adjustable. Pixel coordinates and
an Apply Brush button provide a keyboard alternative. Local stroke undo and reset affect only
the preview; accepting records one painting undo step. Cancel keeps the artwork unchanged.
New Horde illustrations retain an optional `image.sourceDataUrl` before automatic cutout.
Older pictures can load a matching original (same dimensions, at most 2048 by 2048). Without
that original, restoration recovers the image as it was when the dialog opened. Lost detail
cannot be recovered from the transparent PNG alone. No paid or remote service is used by this editor.

The editor's **Library** contains uploaded images, saved paintings and illustrations, personal
sections, and named site versions. It keeps the existing editor layout. All controls have
Bulgarian and English labels, native dialog focus handling and keyboard alternatives.

- Images can be searched, renamed, organised with a folder label and given alternative text.
  Reusing an uploaded PNG preserves its alpha channel. The blog image dialog also offers the library.
- A selected section can be saved and reused on another page or project. Insertion creates fresh
  block IDs, resolves anchor collisions and copies uploaded media into the destination project.
  Saved sections are private to their creator. Other project members cannot see that personal list.
- Double-click a heading or paragraph in the preview to edit its text. Enter commits, Shift+Enter
  inserts a line break and Escape cancels. The selection toolbar provides a keyboard alternative,
  colours, alignment, movement, duplication, deletion, saving a section and a scoped snail request.
  Each accepted edit is one normal undo step.
- A named version captures **all pages, page order, site settings and theme tokens**. Its preview
  allows choosing a page. Restoring checks the site's current revision and creates a backup first.
  Publishing from either project management or the editor also saves a version first. Versions do
  not replace media files, blog post history, form messages, collaborators or published deployments.
  Restoring the editable site does not republish it.
- A scoped snail request can change only the selected block and its descendants. The client checks
  operation targets and the original subtree again on acceptance. An image region request sends
  only that artwork, uses the person's rectangle as the authoritative inpainting mask, and copies
  original pixels outside the rectangle. Its result is always a preview requiring acceptance;
  changing or deleting the original invalidates the pending result.
- Project duplication creates a new unpublished project, copies page documents, settings, tokens,
  modules and independent image files, and resets copied blog posts to drafts. It does not copy
  collaborators, invitations, secret integrations, form messages, deployments or version history.

## Storage and API

Run the normal Drizzle migrations when deploying the API; migration `0012` adds `workspace_entries`.
Its project/kind/date and user/kind indexes support project libraries and the private section list.
The production API stores entries in PostgreSQL; the demo API persists them in browser storage.

Authenticated routes (viewer for reads, editor for writes):

| Method | Route                                                             | Purpose                                                               |
| ------ | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| GET    | `/api/projects/:projectId/workspace?kind=media\|section\|version` | List and current revision; version lists omit snapshot bodies         |
| GET    | `/api/projects/:projectId/workspace/:id`                          | Read a saved entry and full snapshot                                  |
| POST   | `/api/projects/:projectId/workspace`                              | Save `{kind,name,data}`; version snapshots are captured by the server |
| DELETE | `/api/projects/:projectId/workspace/:id`                          | Delete a creator-owned entry                                          |
| POST   | `/api/projects/:projectId/workspace/:id/restore`                  | Restore with `{revision,backupName}`; stale revision returns 409      |
| POST   | `/api/projects/:projectId/duplicate`                              | Create an independent copy with `{name}`                              |

Zod request/response contracts live in `services/api/src/workspace/contracts.ts`. The server's
`/api/openapi.json` includes the generated routes. Existing page changes and restoration continue
to use schema operations and page version records.
