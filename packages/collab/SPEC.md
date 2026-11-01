# @ssb/collab

## Purpose

Drawing together (rooms of friends): the messages people of a room send each other, checked before anything is drawn, and the parts of working together that are pure logic – the pace of live messages, the order of each person's steps, the shared sketch, the order of the painting's layers and who keeps a WebRTC offer. No DOM, no Supabase: the studio's rooms use it with Supabase Realtime and WebRTC, and the tests without either.

## Inputs

- Room events from other browsers (`unknown` until checked), each with who sent it from the transport.
- Paint instructions (`PaintOp` of `@ssb/paint`) and sketch strokes (`Stroke` of `@ssb/sketch`).
- The people of a room: id, owner or guest, when they came in.

## Outputs

- `roomEventSchema`, `readEvent(value)`: a step (`step`: a surface, the author's count `seq`, a `Change`), what someone is doing right now (`live`: the cursor, the paint instructions since the last message, the sketch stroke so far), how someone is (`status`: surface, tool, voice), a chat message (`chat`), a caption of the voice chat (`caption`), WebRTC signalling for one person (`rtc`), and the owner's word (`room`: closed, or someone removed).
- `Change`: strokes added to or taken away from the sketch, paint instructions, a part of the painting as a picture of the rooms bucket (`paint-patch`: its box and path), the layer emptied.
- `fitsInEvent(event)`: whether an event stays under 200 KB (Supabase takes 256 KB a broadcast); bigger changes go to the storage as pictures.
- `createPacer({ interval, send })`: live messages at a steady pace – the newest cursor, all the drawing since the last one, nothing while nothing changes; `flush` at once (a stroke ended), `stop`.
- `StepLog`: each person's steps on each surface in their order – `next`, `seen` (drawn already) or `gap` (some are missing: the room fills them from the database); `startAfter` a snapshot. `inOrder(steps)`.
- `SharedSketch`: the strokes anyone added and nobody took away, the same in every browser whatever order the steps came in, ordered by when they were drawn; `authorOf`, `countsByAuthor`.
- `layerOrder(people)`: the painting's layers bottom first – the owner, then the guests in the order they came. `roomColors` (as the database's `room_color`), `maxPeople` (4).
- `isPolite(me, other)`, `ignoresOffer(...)`: perfect negotiation of a WebRTC connection between two browsers.

## Depends on

- zod (MIT); types of `@ssb/paint` and `@ssb/sketch`.

## Rules

- Nothing from another browser is drawn, shown or kept before its schema accepts it; numbers, lists and texts have limits, so a wrong or huge message cannot break a painting.
- Who sent an event is what the transport says, never a field of the event.
- Steps of one person are drawn in their order; steps of different people do not depend on each other (each person paints on their own layer; the sketch is a set of strokes).

## Done when

- Unit tests: events taken and refused (a wrong count, an unknown kind, a point far off), the size limit, the pace (newest cursor, drawing added up, silence when idle, flush and stop), the order of steps with duplicates and gaps and after a snapshot, the shared sketch the same in any order, the layer order, perfect negotiation.

## Out of scope

- The transports (Supabase Realtime, WebRTC, the stand-in): `apps/studio/src/rooms`.
- Keeping steps, snapshots and messages: the database (supabase/migrations/…\_rooms.sql).
