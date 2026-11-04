# @ssb/collab

## Purpose

Drawing together (rooms of friends): the messages people of a room send each other, checked before anything is drawn, and the parts of working together that are pure logic – the pace of live messages, the order of each person's steps, the shared sketch, the order of the painting's layers and who keeps a WebRTC offer. No DOM, no Supabase: the studio's rooms use it with Supabase Realtime and WebRTC, and the tests without either.

## Inputs

- Room events from other browsers (`unknown` until checked), each with who sent it from the transport.
- Paint instructions (`PaintOp` of `@ssb/paint`) and sketch strokes (`Stroke` of `@ssb/sketch`).
- The people of a room: id, owner or guest, when they came in.

## Outputs

- `roomEventSchema`, `readEvent(value)`: a step (`step`: a surface, the author's count `seq`, a `Change`), what someone is doing right now (`live`: the cursor, the paint instructions since the last message, the sketch stroke so far), how someone is (`status`: surface, tool, voice), a chat message (`chat`), a caption of the voice chat (`caption`), WebRTC signalling for one person (`rtc`), and the owner's word (`room`: closed, or someone removed).
- `Change`: strokes added to the sketch, ready-made shapes placed, moved or sized (`sketch-shapes`: the whole shape as it is now), strokes and shapes taken away, paint instructions, a part of the painting as a picture of the rooms bucket (`paint-patch`: its box and path), the layer emptied.
- `fitsInEvent(event)`: whether an event stays under 200 KB (Supabase takes 256 KB a broadcast); bigger changes go to the storage as pictures.
- `createPacer({ interval, send })`: live messages at a steady pace – the newest cursor, all the drawing since the last one, nothing while nothing changes; `flush` at once (a stroke ended), `stop`.
- `StepLog`: each person's steps on each surface in their order – `next`, `seen` (drawn already) or `gap` (some are missing: the room fills them from the database); `startAfter` a snapshot. `inOrder(steps)`.
- `SharedSketch`: the strokes and shapes of everyone in the room. Each person adds, moves and takes away only their own, their steps in their order, so every browser ends with the same sketch whatever order different people's steps come in, and undo and redo of one's own work behave as when alone. `strokeList()` by when they were drawn, `shapeList()` each person's in the order they placed them; `authorOf`, `countsByAuthor`.
- `layerOrder(people)`: the painting's layers bottom first – the owner, then the guests in the order they came. `roomColors` (as the database's `room_color`), `maxPeople` (4).
- `isPolite(me, other)`, `ignoresOffer(...)`: perfect negotiation of a WebRTC connection between two browsers.

## Depends on

- zod (MIT); types of `@ssb/paint` and `@ssb/sketch`.

## Rules

- Nothing from another browser is drawn, shown or kept before its schema accepts it; numbers, lists and texts have limits, so a wrong or huge message cannot break a painting.
- Who sent an event is what the transport says, never a field of the event.
- Steps of one person are drawn in their order; steps of different people do not depend on each other (each person paints on their own layer; in the sketch each person changes only their own strokes and shapes).

## Done when

- Unit tests: events taken and refused (a wrong count, an unknown kind, a point far off), the size limit, the pace (newest cursor, drawing added up, silence when idle, flush and stop), the order of steps with duplicates and gaps and after a snapshot, the shared sketch the same in any order (strokes and shapes), redo of one's own stroke and nobody changing someone else's, the layer order, perfect negotiation.

## Out of scope

- The transports (Supabase Realtime, WebRTC, the stand-in): `apps/studio/src/rooms`.
- Keeping steps, snapshots and messages: the database (supabase/migrations/…\_rooms.sql).
