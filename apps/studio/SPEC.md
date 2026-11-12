# @ssb/studio

## Purpose

The web app people use to build their sites. It holds the editor, the drawing canvas, the wizard, the management screens and the chat panel.

## Inputs

- The API described in `docs/api/openapi.yaml`, through the typed client in `src/api`. The client is generated with `pnpm --filter @ssb/studio api:generate`.
- Until `services/api` is ready, `pnpm dev` and the tests use the mock API in `src/mocks` (MSW). At start the studio asks the mock a question only it answers (`/api/__mock`): after a hard reload, which loads the page without the mock's service worker, it reloads once by itself; when DevTools bypass service workers it says so and how to fix it, instead of failing on every page. Demo account: `demo@primer.bg` / `demo-parola`; its three projects use the fixture pages of `@ssb/schema/fixtures`. The mock applies and validates operations like the real API.
- Pages, tokens and site settings from the API are checked with `@ssb/schema` before use (`src/api/pages.ts`).
- What people do: mouse, keyboard, touch and pen (voice later).

## Outputs

- The studio UI, in Bulgarian (default) and English.
- Page changes as operations from `@ssb/schema`, sent to the API (from task A2 on).

## Depends on

- `@ssb/schema` (page format, operations) and `@ssb/blocks` (renderers, CSS generator), from A2.
- `@ssb/a11y` (`announce()`, `describePage()`), from A3.
- `@ssb/paint` (the tools of the paint mode as drawing instructions).
- React 19, React Router 8 (data mode), i18next, Zustand, openapi-fetch, react-colorful (the picker area of the colour picker), @dnd-kit/core (dragging blocks), idb-keyval (unsaved changes in IndexedDB), the Fontsource packages of the six web fonts (see docs/fonts.md), TipTap 3 (the post editor; its packages move together, one version for all).

## Structure

| Folder / file    | Contents                                                                                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| `src/router.tsx` | All routes, their loaders, actions and middleware                                                        |
| `src/api`        | Typed API client (`openapi.gen.ts` is generated, do not edit)                                            |
| `src/mocks`      | Mock API: in-memory data (`db.ts`) and MSW handlers                                                      |
| `src/session`    | Who is logged in (Zustand store), route guards, safe redirects                                           |
| `src/editor`     | Editor frame and the editor store (project, page, selection, history)                                    |
| `src/auth`       | Login, registration and password pages, sign-in with Google and GitHub, form checks                      |
| `src/supabase`   | The Supabase client (the project, or the stand-in without keys), accounts, profiles, signed API requests |
| `src/profile`    | My profile (picture, name, username, words, password, deleting the account), someone's public profile    |
| `src/friends`    | Finding people, friend requests, friends online, invite links, blocking, the bell of notifications       |
| `src/rooms`      | Drawing together: the room's channel and direct connections, the panel "Заедно", a friend's room         |
| `src/projects`   | Project list and the project loaders                                                                     |
| `src/manage`     | Management tab (A17): the panel slot, the built-in panels and their shared parts                         |
| `src/sketch`     | Drawing canvas: board, toolbar, shape palette, texts, storage (A10)                                      |
| `src/paint`      | The paint mode of the editor: the painting engine, tools, dialogs, storage of the paintings              |
| `src/blog`       | The blog (A25): the list of posts, the post editor, its dialogs, dictation and voice commands            |
| `src/landing`    | The start page                                                                                           |
| `src/wizard`     | Guided wizard (A16)                                                                                      |
| `src/layout`     | Page layouts, project navigation, "not found" and error pages                                            |
| `src/components` | Shared accessible pieces: skip link, page heading, tabs, text field, logo                                |
| `src/styles`     | The design system: tokens, base, components, layouts, pages, editor (`index.css` imports them in order)  |
| `src/i18n`       | i18next setup and the translations (`locales/bg.json`, `en.json`)                                        |
| `e2e`            | Playwright tests: axe scan of every route, keyboard-only flows                                           |

## Routes

| Path                     | Page                             | Who         |
| ------------------------ | -------------------------------- | ----------- |
| `/`                      | Start page: the idea, the way in | Everyone    |
| `/accessibility`         | Accessibility statement, reports | Everyone    |
| `/login`, `/register`    | Log in, create an account        | Guests only |
| `/forgot-password`       | E-mail with a new-password link  | Guests only |
| `/reset-password`        | The new password, after the link | Everyone    |
| `/auth/callback`         | Back from Google or GitHub       | Everyone    |
| `/profile`               | My profile, password, account    | Logged in   |
| `/u/:username`           | Someone's public profile         | Logged in   |
| `/friends`               | Friends, requests, invite links  | Logged in   |
| `/invite/:code`          | A friend's invite link           | Everyone    |
| `/rooms/:roomId`         | A friend's room to draw together | Logged in   |
| `/projects`              | Project list                     | Logged in   |
| `/new`                   | Guided wizard (A16)              | Logged in   |
| `/p/:projectId/edit`     | Editor (`?mode=sketch`: sketch)  | Logged in   |
| `/p/:projectId/sketch`   | Leads to the editor's sketch     | Logged in   |
| `/p/:projectId/preview`  | The site as visitors see it      | Logged in   |
| `/p/:projectId/ready`    | End of the wizard (A16)          | Logged in   |
| `/dev/templates`         | Template recorder (`pnpm dev`)   | Logged in   |
| `/lab/collect`           | Collecting drawings (A21)        | Logged in   |
| `/lab/label`             | Labelling drawings (A21)         | Logged in   |
| `/lab/session`           | User testing sessions            | Logged in   |
| `/p/:projectId/manage/*` | Management tab and its panels    | Logged in   |
| `/p/:projectId/blog`     | The blog's posts (A25)           | Logged in   |
| `/p/:projectId/blog/:id` | Writing a post (A25)             | Logged in   |
| Anything else            | "Page not found"                 | Everyone    |

Guests who open a logged-in page go to `/login?redirectTo=…` and come back after logging in. `redirectTo` only accepts paths inside the studio. Logging out opens the start page.

Accounts are Supabase Auth (supabase/README.md): e-mail and password, or Google and GitHub, which come back to `/auth/callback` with a code supabase-js exchanges for a session (PKCE). Registration asks for a username as well (3–20 small Latin letters, digits, _ and .; it is checked before the account is made, and friends find people by it); there is no e-mail to confirm for now. The session stays in the browser; every request to the API of the projects carries it as `Authorization: Bearer …` (`supabase/authorizedFetch.ts`), and the mock API knows people by it (the demo e-mail is the demo account with its sample projects). Without `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the root `.env`, in tests and in the e2e tests (`VITE_SUPABASE_MOCK=1`) the studio talks to the stand-in Supabase of `src/mocks/supabase` at `/__supabase` (in the dev server, so the browsers of an e2e test share it; through MSW in unit tests).

My profile (`/profile`, "Моят профил" in the menu) has four parts, each its own form that says what it saved: the picture (chosen from the computer, the square in its middle kept as 256 × 256 WebP in the person's folder of the `avatars` bucket, a new name each time; "Махни снимката"; without one the first letters of the name stand in), the name, username, a few words (up to 160, the count under the field) and whether friends see the person online, the password (also to add one to an account of Google or GitHub), and deleting the account (a dialog that asks to type the username; the picture goes first, then the account with everything of it). Someone's public profile is `/u/:username`. The display modes and the language follow the person: they are kept in the profile a moment after they change, and the saved ones are brought to a device when the person signs in there (`profile/preferenceSync.ts`); the stand-in does not keep the shared demo account's, so one e2e test's language never reaches another.

Friends (`/friends`, "Приятели" in the menu): a search (a username by its start, a name by any part; the number found is said once a search), the requests got and sent, the friends with "На линия" or "Не е на линия" in words (here in the last 90 seconds, for people who let friends see it: the studio says it is open every minute while its tab is visible), and an invite link that makes friends of anyone who opens it for a week (`/invite/:code` shows who invites before signing in, and an account made from there comes back to accept). Every button says whose it is ("Приеми поканата на Ана Иванова"), and the action itself says what it did, because the button may be gone by then (a request that became a friendship). Someone's public profile has the same buttons and "Блокирай": a blocked person cannot find, ask or see the one who blocked them. The bell beside the menu (and in the editor's bar) has the number of new notifications in its name, says new ones as they arrive (Realtime from the project; the stand-in is asked every 3 seconds), and opens a dialog with them, where a request can be answered; opening it marks them read.

Drawing together (`src/rooms`, the database in supabase/migrations/…\_rooms.sql): the button "Заедно" beside the assistant's in the corner of the sections opens a panel in their place (like the assistant's chat, and opening one closes the other; Escape or its close button go back to the button). There the owner of the project names a room and starts it; the address keeps it (`?room=<id>`), so a reload comes back in. The panel has who is in the room (a band of their colour beside the name, never the colour alone; invited, here or not, painting or sketching, in the voice chat), friends to invite (online ones first; at most four people in a room), the chat (kept in the database, the last 100 come with the room; new messages are said, not read again by the list) and "Край на рисуването", which ends it for everyone. A friend comes in from the invitation in the bell ("Влез в „…“"), or from "Рисуваме заедно" on `/friends`, to `/rooms/:roomId`: the drawing in the middle and the same panel beside it, with "Излез от стаята"; the owner may send someone out. Coming in, someone coming or going, the end and every new message are said (`announce`). The room's channel is a private Supabase Realtime channel `room:<id>` (only its members; without keys and in the e2e tests the stand-in's WebSocket hub `/__together` of the dev server; in unit tests a hub in memory). It carries what everyone does as checked events of `@ssb/collab`; what someone draws right now goes over direct WebRTC connections between the browsers (and the channel at most 4 times a second while there are none), so the project's Realtime quota is kept for the steps, the chat and the signalling. Each finished step of the painting or the sketch goes to everyone at once and to the database a moment later, a few at once; each person's steps are given to the surfaces in their order, a missing one is fetched from the database, and someone who comes later gets everything kept so far.

The sketch together (`rooms/sketchSync.ts`): everyone keeps their own strokes and shapes with their own undo; each change of them goes to the room as steps (strokes a few at once, a very long stroke thinned to 4000 points), and everyone else's are drawn with them – the board, the description ("Нарисували са: Ана Иванова – 3, вие – 2.") and what the drawing is read as. Someone else's lines are not erased and their shapes not moved (the arrow keys and Delete say whose it is; the eraser says once that only whoever drew a line erases it). What the others draw right now shows over the sheet in their colour with their name at their pointer (a picture only; the people of the room say who is sketching). Only the owner turns the sketch into blocks: that takes everyone's drawing away, and undoing it brings it all back as the owner's. The owner's page goes to the room a moment after each change (`update_room_page`), so the guests draw over the site as it is now. A guest sketches on `/rooms/:roomId` (`rooms/GuestSketch.tsx`): the same sheet over the owner's page (checked before it is shown, `rooms/roomCopy.ts`; a blank sheet without one), with the pen, the eraser, moving shapes and the hand, the ready-made shapes, their own undo and "clear mine", but no gestures and no turning into blocks, which change the owner's page. Coming back, they find their strokes and shapes as theirs. The painting over the site together (`rooms/paintSync.ts`): everyone paints on a layer of their own, so nobody's paint, eraser or undo touches anyone else's. The engine tells each step as the drawing instructions painted (a stroke, a shape, text), or as a picture of the box that changed (the bucket, a selection, undo), kept in the room's storage, or as the layer emptied; each person's steps are drawn on their layer in their order (a picture before what follows), and the layers lie in the room's order – the owner's at the bottom, then the guests' as they came. What someone paints right now is seen before it is a step, and their pointer with their name. When the owner saves onto the site, every layer goes into the sections. A guest switches between the sketch and the painting with tabs on `/rooms/:roomId` (only the open one is there, so the others see which); the painting has the editor's tools over the owner's page and "Изтегли картинката". The voice chat (`rooms/voice.ts`, `RoomVoice.tsx`) is in the same panel: "Включи се в разговора" asks for the microphone (and says why when it does not come), "Заглуши микрофона" is a toggle button, "Излез от разговора"; everyone else's voice plays with a loudness of its own (a slider named by the person), and who speaks has "говори" in words beside their name and a frame. The voices go over the direct connections and play outside the panel, so closing it keeps the talk. Live captions (a switch, with a note that Chrome's recognition goes through Google) write down what I say: the words so far show to the others under "Казва се сега", and a finished phrase goes to the chat as said aloud; nothing goes while muted.

The start page (`src/landing/LandingPage.tsx`) is a designer's desk you scroll along (the atelier): one birch desk under everything, and on it the objects of each chapter, cut out of generated pictures with one soft shadow (`src/landing/media/atelier`, `art.ts`). Text always stands on paper or the light desk, never on cork; titles in Unbounded, handwritten notes in Caveat, the rest in Manrope (all with the common letter forms; the easier-to-read font of "Достъпност" replaces them all). docs/landing/atelier.md has the plan and the picture prompts.

- The lettering (`Hero.tsx`, `Lettering.tsx`, `toolScript.ts`): the tools on the desk letter the name of the studio and go back to their places, in under five seconds. The name is set like the title of the sign – the type of the logo at its boldest, in the dark coral of "Ние ще го построим." The lamp turns to it and lights it; the coral pencil rules two guide lines; the blue pencil sketches the axes of its letters (one stroke each: the S, the stem, arm and leg of the k, …) and is sharpened before it lies down; the fine brush goes along the same axes and the letters show where it passes (a mask of wide strokes over the text, all of it shown once the brush is done); the flat brush lays a gold stroke under the name; the tangerine pencil draws three stars of the kickers round it; the eraser rubs the guides out. Each tool travels from where it lies, is turned to be held, follows the path of its line (`animateMotion`, on the same clock as the line, so its tip is at the end of it; the time on each axis as long as the axis, `trace`) and goes back; the scene restarts whenever the page is shown. With less motion the finished name lies there with the tools beside it. It is decoration: the logo and the title say the name. Beside it a paper sign with the title (sized by the sign's width, so it fits in every language) and the way in; around it a lamp, a ruler, pencils, an eraser and a sharpener, standing still, and high in the top right corner a cup of coffee that tips over once the paint has been poured (`CoffeeCorner.tsx`). The rag beside it takes the coffee away where it passes (`coffeeWipe.ts`: most of it in one pass, nearly all in two, leaving streaks), by hand or by itself when pressed (keyboard too), and once clean spills the cup again.
- How it works (`HowItWorks.tsx`), on a green cutting mat: the same sketch drawn, recognized under tracing paper with its boxes named, and laid out on a tablet, joined by drawn arrows, each with an index card; the sketch language as index cards.
- "Опитайте сами" (`SketchPlayground.tsx`): a sheet of squared paper to draw on with a mouse, finger or pen, or, without drawing, pencil-shaped buttons that add the symbols; the studio's own recognizer (`sketchToPage`) makes a little site of it on a tablet and says in words what it found.
- The tools: everything the studio does as objects with paper tags; the three ways to start as index cards.
- A cork board (`CorkBoard.tsx`): accessibility on sticky notes and who it is for on photo stickers, pinned and tied with one red thread that runs row by row like a snake, along the pins and down the sides, never over text, and sways.
- The gallery: the five templates of the wizard as polaroids on a line with clothespins, drawn from their own blocks in their own palettes (`TemplateGallery.tsx`), beside a framed Mona Lisa; the questions as index cards that open (`details`, `FaqCards.tsx`), one at a time: opening another closes the one that was open; the call on a sheet that gets stamped "Готово!".
- Always there: a paper plane in three dimensions (two wings and a keel) that takes off from the ruler and flies over the page as it is scrolled (`PaperPlane.tsx`, `flightPath.ts`): a smooth curve walked at an even speed, the nose always where it flies (down when it turns down), banking into each turn as much as the turn is tight; it climbs and dives (bigger, its shadow further away), loops, does two barrel rolls and leaves a dotted pencil line. It glides after the scrolling, turns round when the page is scrolled back, hovers a little in the air, and flies until the footer is on the screen, where it lands and stays. Pressed, it crumples into a ball of paper that falls onto the footer; the ball can be dragged and thrown, or pressed to toss it (`paperPhysics.ts`: gravity, bounces off the sides and the floor, the speed of falling paper). The menu has the chapters of the page at its top (choosing one moves focus to it).
- Motion: entrances move position only (text is never faded, `reveal.ts`); the notes, the polaroids, the thread and the plane in the air sway once and rest, so nothing moves for more than five seconds by itself and the page needs no pause button (WCAG 2.2.2); what sways waits in chapters off the screen (`offscreen.ts`). With less motion nothing moves: the name is simply painted, the plane is not there and the cup stands.

Its buttons lead to registration and login, or to the projects for people who are logged in.

Every page outside the editor lies on the same desk (`styles/atelier.css`, `styles/atelier-pages.css`): the page on a sheet of paper, or on its one card (login, the wizard, "not found"), held by washi tape; titles in Unbounded, notes in Caveat, the rest in Manrope; pill buttons with a graphite outline, the important one coral with graphite letters (4.8:1). Text always stands on paper. There is no bar across the top: the name lies on a paper label in one corner (to the start page, or to the projects once logged in) and the menu is a pad of sticky notes in the other (`layout/DeskMenu.tsx`, at the bottom on phones). It opens a modal dialog – a notebook sheet – with who is logged in, the chapters of the page, the pages ("Вход" and "Създайте профил", or "Моите проекти" and "Нов сайт"), "Достъпност", the language and "Изход". The editor keeps its own bar, on a paper strip, and shows the site on the desk. In high contrast the desk and the paper are plain white.

While the studio loads (a restart, a first visit) it shows the desk with a sheet taped to it, where a pencil sketches a little site – a header, a picture, text, a button – stroke by stroke, the tip always on the line being drawn (`layout/LoadingSketch.tsx`, `loadingTimeline.ts`); the colours wash in and it starts again. Under it the name, "Зареждане…" (the `status` screen readers hear) and a few words that change ("Острим моливите…", for the eyes only). With less motion the finished drawing lies still and the words stay.

## Rules

- Every page change goes through operations from `@ssb/schema`. The editor store only loads pages; it never edits them.
- No literal UI text. Every text comes from `src/i18n/locales`; `bg.json` is the source and `en.json` has the same keys and placeholders (a test checks this). ESLint (`i18next/no-literal-string`) blocks literal text in JSX and in `aria-label`, `alt`, `title`, `placeholder` and `label`.
- Every page has one `h1` (`PageHeading`), one `main#main-content`, the skip link as the first Tab stop and its own tab title (`useDocumentTitle`). After each navigation focus moves to the new `h1`.
- Forms: visible labels; hints and errors linked with `aria-describedby`; after a failed submit focus goes to the first invalid field; problems with the whole form use `role="alert"`.
- Controls are at least 44 px high, focus shows a 3 px ring, text contrast is at least 4.5:1 and UI borders at least 3:1. Nothing is shown by colour alone.
- Every new function gets a test. Whole-app tests render the real routes against the mock API (`src/test/renderApp.tsx`).

### Live preview (A2)

- The editor route loads the site (settings, tokens, pages) and the page (`?page=` or the home page) into the editor store. It does not reload after unrelated actions, so unsaved changes are never replaced.
- The preview is an `<iframe srcdoc>` with `sandbox="allow-scripts"`: the site's CSS never mixes with the studio's, and the page cannot reach the studio (its origin is opaque).
- The first document is `renderDocument` from `@ssb/blocks` in editor mode (blocks get `data-block-id`) plus the bridge script (`src/editor/preview/bridge.ts`). Without those two, it is exactly the published page (a test checks it).
- After that every change is sent as a message with the new body and CSS, so the frame never reloads and keeps its scroll position.
- Bridge messages: from the preview `ready`, `hover`, `select`; from the studio `render` and `highlight` (outlines with the block's name). Messages are only accepted from the other window.
- Links in the preview select their block instead of navigating and are taken out of the Tab order: keyboard and screen reader users edit through the layers tree and the settings panel.

### Layers tree (A3)

- `src/editor/layers/LayersTree.tsx` follows the WAI-ARIA tree view pattern with `role="tree"`, `treeitem` and `group` on `div` elements (jsx-a11y strict does not allow these roles on lists). One item is in the Tab order: the last focused one, or the selected one.
- Keys: Up/Down move, Right opens or goes to the first child, Left closes or goes to the parent, Home/End, Enter selects, Delete deletes after a confirmation dialog, F2 renames (Enter keeps, Escape cancels, an empty name removes the name).
- Each item reads as one sentence: type, heading level, the name people gave it and a short summary, e.g. "Заглавие, ниво 1: Моята история".
- Selection and hover are shared with the preview. A block selected in the preview opens its parents in the tree. Every new selection is announced with `announce()` from `@ssb/a11y`.
- Deleting and renaming are operations (`remove`, `updateMeta`) applied through `useEditorStore().apply(ops, label)`, one undo step each.
- `ConfirmDialog` uses a native modal `<dialog role="alertdialog">`: focus starts on Cancel, Escape cancels, focus goes back when it closes.

### Properties panel (A4)

- `src/editor/properties/` builds the settings of the selected block from its definition. No block has panel code of its own.
- Schema to control (`controls.ts`): string → text field (a text area when it may be longer than 200 characters), enum → select, number with both limits → number field and slider, boolean → switch (a checkbox with `role="switch"`), object → fieldset, token references → a select of the theme's tokens, colours → a theme colour or a colour code (A5 replaces it with the colour picker).
- Hints in the schema: `.meta({ control })` asks for `textarea`, `url`, `image`, `colour` or a custom control; `.meta({ group: 'advanced' })` moves a prop to "Advanced".
- Labels, help and option names come from the block's `labels` (by the `.describe()` key) in the studio language; the style labels come from `editor.properties.styles` in the translations.
- Groups: Content (props), Style (the block's `styles`, for the view chosen in the top bar: desktop → base, tablet → tablet, phone → mobile) and Advanced (the layer name and props marked advanced).
- Every valid change is one operation (updateProps, updateStyle or updateMeta), checked with `checkOp` and applied with `apply(ops, label)`. Clearing an optional field removes the value (`null` in the patch). A style value equal to the inherited one is not stored.
- Invalid values stay in the field and are not applied. The error under the field is linked with `aria-describedby`, the field gets `aria-invalid` and the error is announced once. Zod issue codes become translated messages (`fieldValues.ts`).
- Escape hatch: `registerPropertyControl(name, Component)` (`customControls.ts`); a prop asks for it with `.meta({ control: name })`. If no control has that name, the generic one is used.

### Colour picker (A5)

- `src/components/colour/ColourPicker.tsx` is used by every colour field (and later by the theme editor). It is a fieldset of native radio buttons, so arrow keys move between the choices: "Default" (for optional values), the theme colours, the recent colours, then "Own colour".
- "Own colour" opens the react-colorful picker area and hue slider (both keyboard operable, named in the studio language) and hex, RGB and HSL fields that stay in sync. A wrong code shows an error next to the field and the last valid colour stays. Where the browser has the EyeDropper API (Chrome, Edge) a button picks a colour from the screen; elsewhere the button is not shown.
- Recent colours: the last 8 own colours, kept in localStorage (`ssb.recentColours`); a colour is remembered when focus leaves the own colour, at the end of a drag and after the eyedropper or "fix".
- Contrast: text colours are checked against the background they sit on (the block's own or the nearest ancestor's, otherwise the theme background), backgrounds against the text on them (`src/editor/properties/colourContext.ts`). The result is a sentence ("4,47:1 – само за голям текст…") with a check or warning sign, never only a colour. Ratios are rounded down, so a failing pair never shows as 4,5:1.
- "Fix the contrast" applies `fixContrast` from `@ssb/a11y` (closest lightness that passes AA, same hue) and announces the new ratio. A change that makes a passing pair fail is announced once.

### Moving blocks (A6)

- `src/editor/move/moves.ts` has the rules, without React: where a drop lands (`zoneAt`, `placeFor`: the top and bottom quarter of a block mean before and after, the middle means inside when the block can hold the dragged one), whether a block may go there (`moveProblem`: allowedChildren from the registry, never inside itself, not where it already is), keyboard steps (`stepPlace`) and every allowed place (`validPlaces`).
- Every move is one `move` operation through `useMoveBlock()`, so it is one undo step, and says where the block went ("Преместено: … Позиция 2 от 4 в „Секция: Начало“.").
- Dragging (`MoveProvider`, dnd-kit): mouse and touch (a short hold, so a finger can still scroll) in the layers tree and over the preview. The preview is another document, so the bridge reports where the blocks are (`layout` message) and the studio lays drop boxes over the frame while dragging; the selected block gets a "Премести" handle there. The drop place shows as a line (before, after), a box (inside) or a dashed red box (not allowed); the drag preview says it in words, e.g. "Тук не може. „Колона“ не може да е в „Секция“. Може да е само в: Колони." Dropping there changes nothing.
- dnd-kit's screen reader announcements and instructions are translated. Its keyboard sensor is not used: its attributes would break the tree pattern, and keyboard users have the alternatives below.
- Without dragging (WCAG 2.5.7): Alt + Up/Down moves the focused tree item among its siblings, Alt + Left moves it out after its parent, Alt + Right into the end of the block above; the buttons "Премести нагоре", "Премести надолу" and "Премести в…" act on the selected block. A button that cannot act stays focusable (`aria-disabled`) and says why. "Премести в…" is a modal dialog with two selects: the containers that accept the block, then the position in it.

### Responsive views (A7)

- The device switch in the top bar picks desktop (1280 × 800 px), tablet (768 × 1024 px) or phone (390 × 844 px). The page is laid out at exactly that size inside the frame, so the site's media queries (`@ssb/schema` breakpoints, the CSS generator of `@ssb/blocks`) see the real device width, and the frame is shrunk to fit the centre when needed. A line above it says the view, the width and the scale.
- Style fields edit the current view: desktop → `base`, tablet → `tablet`, phone → `mobile`. Values are inherited base → tablet → mobile (column spans do not reach phones).
- In tablet and phone views a field with no value of its own says "Наследено от изглед „Компютър“." (linked with `aria-describedby`); the empty choice of a select or colour field names the inherited value ("Като в изглед „Компютър“: Голям"). A field with its own value gets "Върни наследеното", which removes it (`null` in an `updateStyle` patch), announces it and keeps focus on the field.

### Undo, redo and autosave (A8)

- History: every `apply(ops, label)` is one undo step of operations and their inverses. Changes with the same `group` within 1.5 s grow the last step instead: the letters typed into one field, the steps of one slider or colour drag (the properties panel groups by block and field). Undo applies the inverses, redo the operations again; a new change clears the redo list.
- Ctrl+Z / Cmd+Z undoes, Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y redoes, anywhere in the editor except in an open dialog and the rename field (the physical key counts, so the Bulgarian layout works). The toolbar buttons do the same, carry `aria-keyshortcuts`, stay focusable when there is nothing to do and say so. Each undo and redo is announced: "Отменено: промяна на „Текст“ в „Заглавие“".
- Every operation that changes the page, undo and redo included, goes into `pending` in the store. The autosaver (`src/editor/save/autosave.ts`) sends them 2 seconds after the last change with the version they were made on, one batch at a time; changes made during a save go in the next batch.
- Unsaved operations are mirrored to IndexedDB at once (`offlineQueue.ts`). Without a connection (`navigator.onLine`, or a request that fails) nothing is sent; the status says so and the batch goes when the `online` event comes or after 10 s. When the editor opens a page and finds kept changes for the same version, it re-applies and saves them and announces it; kept changes one version behind already reached the server and are dropped; older ones stay kept and the status says the page changed elsewhere.
- Before another page or project opens, the loader saves what is pending (or keeps it offline). Leaving the tab with unsaved changes makes the browser ask first.
- The status in the top bar is in words: "Всичко е записано.", "Има незаписани промени.", "Записване…", "Няма връзка…", "Страницата е променена другаде…", "Записването не успя…". Screen readers hear the problems and the recovery, not every "saved".

- "Машина на времето" (by undo and redo; `TimeMachine.tsx`, `historySteps.ts`): a strip under the preview with every step of the history in the order it was made (the undone ones after now), each step stamped with its time. Its slider (Home, End and the arrow keys; said as "Стъпка 2 от 5: добавяне на „Отзиви“, преди 3 минути.") shows the page and the theme as they were at that step – a copy, nothing changes – with the blocks that differ from now outlined ("различно от сега"); dots along it are the same steps for the pointer. "Пусни историята" plays the page from its start to now; "Върни тук" brings that step back as one new step (page and theme), so Undo returns to now; Escape or "Затвори" closes it.

### Adding blocks and conflicts (after Phase 1)

- "Добави блок" (`src/editor/library/BlockLibrary.tsx`) lists the blocks by kind, each a button with its name and description. A new block goes into the selected block when it may hold it, otherwise right after it (or after the nearest parent that accepts it), and without a selection at the end of the page before the footer. Sections start with a heading, columns with two columns of text. One insert operation, the new block is selected and the place is announced.
- When saving meets a version conflict (another tab or person saved meanwhile), or kept offline changes belong to an older version, the editor shows "Страницата е променена другаде" (`src/editor/save/ConflictNotice.tsx`): "Запази моите промени върху новата версия" loads the latest version and re-applies the unsaved operations when they still fit and the page stays valid; "Отхвърли моите промени" (after a confirmation) continues from the latest version. Nothing is sent while the choice is open.
- Dialogs keep Tab inside (`useFocusWrap`): after the last control focus goes back to the first.

### Ready sections

- "Добави блок" starts with "Готови секции" (`src/editor/library/sectionTemplates.ts`): an opening banner (a dark tall band with the main heading and two buttons), features with icons, services in cards, about us (a picture beside the story), a gallery, testimonials in cards, numbers on a band in the main colour, questions and answers, a call to action and contact (phone, email and address beside the form). Each is a button with a small drawing of the section, its name and a description; a click (or Enter) puts the whole section where a new section would go, as one insert (one undo step), selects it and says so.
- They are built from the blocks like anything people make (sections with tones, heights and pictures, columns, cards, features, quotes, numbers, questions), with words in the studio's language to change. The banner takes the page's main heading only when the page has none; the about and contact sections take the addresses `#za-nas` and `#kontakti` only when no other section has them, and the other sections' buttons lead there.

### Theme editor (A9)

- The settings panel has two tabs: "Блок" (the selected block) and "Тема на сайта" (`src/editor/theme/ThemePanel.tsx`).
- Ready-made themes (`themes.ts`): classic (the default tokens), bold (coral and cream, Montserrat, soft corners), elegant (burgundy and ivory, PT Serif headings, sharp corners), night (a dark background with warm accents), calm (soft colours, more space), nature, and high contrast (yellow and white on black, AAA everywhere). One click applies all tokens as one step; the current theme is a pressed button.
- The five colours open the colour picker of A5 in a disclosure each, checked against the background (the background against the text). "Четимост на цветовете" lists every pair people read (text, primary, secondary and accent on the background, and the text of primary buttons) with its ratio in words.
- Fonts: system fonts and six web fonts with Cyrillic (docs/fonts.md); spacing (four steps of the spacing unit) and corner radius (four sets), with "own" shown for values from elsewhere.
- Every change is one `updateTokens` site operation (`@ssb/schema`) through `applySite()`: one undo step (a dragged colour too), autosaved to `POST /projects/{id}/site/operations` with the site version, and shown in the preview at once (the tokens become CSS custom properties).
- The preview may not fetch fonts from the studio (sandboxed frame), so the studio loads the font files of the theme and sends `@font-face` rules with data: URLs in a `fonts` bridge message.

### Drawing canvas (A10)

- One place for the whole site: the site is in the middle and its sections are beside it (`src/editor/dock`): "Рисунка", "Скица", "Блокове" and "Настройки". A column of big buttons – a drawing over a word, one under the other, in that order (a row above the section on narrow screens) – opens them one at a time beside it; each button says whether its section is open (`aria-expanded`, `aria-controls`), and the open one is lifted on a graphite line. Opening one of the first three is working on the site that way – the editor's mode, marked on its button with a coral band, kept in the address as `?mode=sketch` / `?mode=blocks` (the old `/p/:projectId/sketch` leads there); the editor starts painting (no `?mode=`), with its section open. The settings open in place of the way of working, which stays as it was; a new way of working chosen anywhere (a button in the settings, the address) opens its section, and F8 opens the settings for the review box. Each section is a complementary landmark named by its title; "⇄" in its title moves it to the other side of the site (open there, so two can be seen at once), "Всичко вляво / вдясно" under the buttons moves them all, and this browser remembers the layout (`ssb.editor.dock`). The sketch and the painting keep their own state and put their tools into their section through a portal; sections not open stay in the page, hidden.
- Drawn icons (`src/art`): 74 pictures cut from five icon sheets drawn for the studio (the sections and the strip, the sketch, the painting tools, the brushes and the hand, the editor's buttons; 96 × 96 WebP with a transparent background) stand in for the line icons in the sections, the tools, the top bar and the strip of a folded column. `DrawnIcon` shows the drawing where there is one and the line icon otherwise; high contrast shows the line icon, which is clearer. Every one is decoration (`alt=""`, hidden from screen readers): the buttons say their names in words.
- A column ("Дясна лента" / "Лява лента", a named region) starts at half the screen and is as wide as people make it, 15–80 % (two columns are narrowed together so the site keeps a fifth): its edge is dragged with the mouse, a finger or a pen (a double click brings it back to half); keyboards and screen readers use the native slider "Ширина на дясната лента" in that edge (arrow keys, Home, End; "50 % от екрана"), whose Enter folds the column. "Свий лентата" (under the buttons) folds it to its buttons, the site taking the whole screen; a button opens the column on its section, "Разгъни лентата" opens it as it was. Folded, the sections stay in the page (hidden), so the camera and what is typed go on. Widths and folding are remembered with the rest of the layout. In the blocks the site is the live preview; in the sketch and the painting it is the same page at 1280 px (`SiteBackdrop`, as tall as the page, with the drawings over the sections), under the sheet or the painting. A selected block carries over: in its settings "Скицирай блокове тук" and "Рисувай върху него" open the sketch or the painting at that block, and blocks made from a sketch are selected for the blocks mode. A changed page goes into the same frame document (`putPage`), so the site never reloads or flashes.
- The new mode is announced; the h1 becomes "Скица на „…“". In the sketch the tools are on the left, the site with the sheet over it in the middle on the desk (it fills the height and scrolls), and the way to the page on the right; the page's history and the preview device leave the top bar, and Ctrl+Z undoes the drawing instead of the page. The sheet is 1280 sketch units wide (`@ssb/sketch`) and as tall as the page and 480 units more (at least 1800), the dotted paper showing under the end of the page; at 100 % its width fits the board, zoom goes from 50 % to 400 % and keeps the middle of the view in place.
- Tools (native radio buttons): pencil, eraser (removes every line or shape it touches; one drag is one undo step), move (drag a shape, or its corner to resize) and hand (pan). Undo and redo (also Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl+Y), zoom buttons, "Цял лист", clear (after a confirmation, undoable).
- Pointer Events for mouse, touch and pen; coalesced events give every point of fast movement. Each point is [x, y, time, pressure]: pens keep their pressure, mouse and touch get 0.5 and perfect-freehand simulates pressure from speed. `touch-action: none` on the sheet, so a finger draws instead of scrolling (the hand tool and the scroll bars pan).
- "Изглаждане при треперене на ръката" averages each point with its neighbours and smooths harder; the choice is remembered in localStorage.
- The board scrolls; the canvas lies over its visible part only, so it stays small at any zoom, and is redrawn on every change and scroll (`drawSketch`).
- Keyboard and screen readers: the board's first Tab stop is "Рисуване с клавиатурата: към готовите фигури". The shape palette adds a perfect shape under what is drawn so far (the first one under the selected block, else under the whole page) and moves focus to it. Every palette shape on the sheet is a real button over the drawing, in reading order, named with what it is, where it is and its size ("Снимка, горе вляво, 560 на 360"). Arrow keys move it (10 units, 1 with Alt), Shift + arrows resize it, Delete removes it (focus goes to the next shape); every change is announced. A series of key presses on one shape is one undo step.
- The board is a group named "Лист за рисуване" and described by the text summary under it ("На листа: 3 линии и 2 фигури. Фигури: Заглавие горе вляво; …"); the canvas itself is hidden from screen readers.
- The sketch is kept per project in IndexedDB (`ssb-sketches`), checked with `sketchSchema` when loaded, and saved right after every change ("Запазено в този браузър.").
- "Превърни в блокове" (A14) runs `sketchToPage()` with the recognizer and the samples recorded in this browser. Nothing recognized: it says so. Otherwise the blocks go on the page where they were drawn (`sketchPlacement`): a drawing inside a section adds its blocks to that section among its blocks by height (when the section may hold them), anywhere else they become new sections between the ones above and below; a drawn menu goes first, a drawn footer last. One undoable step of the page, announced with how many blocks and where (and how many signs were not recognized); the first new block is selected and brought into view, and the sheet is clear again. Undo in the sketch takes the blocks away and brings the lines back together (redo both again), as long as that step is still the page's last one. Palette shapes always become blocks with confidence 1.
- Live sketch (`liveReading`, `LiveSketch.tsx`): while people draw, every block the drawing is read as is pinned to it – a dashed outline and its name with how sure the reading is in words („Снимка сигурно“, „Текст? може би“); once the pen rests (0.9 s) the reading of hand-drawn lines is announced ("Чета: Снимка, Текст."). "Превръщай веднага в блокове" (a switch in the tools, kept in localStorage `ssb.sketch.live`) turns the drawing into blocks 1.2 s after the pen stops, the same way as the button (one step to undo); a green outline then moves from the lines to the new block on the site and fades (not shown without motion).
- Pen gestures (`gestures.ts`, the tool "Жестове"): a stroke drawn with it does not stay on the sheet but changes the site under it – a scribble over a block deletes it, a loop around a block selects it, a line from a block to another place moves it there (into the section at that point, among its blocks by height, else between the page's own blocks), a line under a heading makes it one level bigger (never a second h1), a check mark over a block the sketch was unsure about confirms it. The stroke stays a moment with what it did, the same is announced, and each change is one step of the page; Ctrl+Z here undoes it while it is the last thing done. "Жестове с молива" in the side column draws each gesture and names its keyboard way (the layers tree, "Премести в…", the level field, F8).
- "Как се рисува" (A13, `SketchLegend`): a native `<details>` above the palette listing every sketch signature of every block (from the same definitions as the meaning rules), drawn as a small symbol and said in words with Bulgarian adjectives that agree with the shape ("Малък широк правоъгълник става „Бутон“").
- "Оцвети групите" (A11) draws each group of strokes (`preprocess()` of `@ssb/sketch`) in its own colour, strokes dropped as noise faintly, and the summary says how many groups there are.

### The editor's own settings

- The settings' tab "Редактор" (`EditorPrefsPanel`, `editorPrefs.ts`) holds how people like the editor itself, kept in this browser (localStorage `ssb.editor.prefs`), not with the site: "Размер на редактора" (Малък 75 %, Среден 87,5 %, Голям 100 % – the root font size while the editor is open, `data-editor-size`; "Големи цели" is always full size), "Редакторът се отваря в" (Рисунка, Скица or Блокове when the address names no mode, from the next opening), "Частите на редактора" (all sections right or left of the site), "Подсказки под инструментите" (the sentence under the sketch tools that says what the chosen one does) and a link to "Управление" for the rest of the site's settings.

### The visitor's eyes

- In the settings' tab "Посетител", "Как го вижда посетител" (a native select, `src/editor/visitor`) shows the page as one kind of visitor meets it, with a sentence on who that is; the preview gets it as a `simulate` message and nothing about the page changes.
- "Без червено / зелено / синьо": colour-matrix filters on the whole preview (protanopia, deuteranopia, tritanopia). "Замъглено зрение": blur and less contrast.
- "Трепереща ръка": every target under 24 × 24 px (WCAG 2.5.8) is outlined with its size, and listed.
- "Само с клавиатура": the links and buttons are numbered in Tab order and joined by a dashed line; one without a name is red with a warning sign and listed; "Мини с Tab" walks the order, outlining and announcing each stop. The preview reports the stops in a `targets` message (checked like every message).
- "С екранен четец": the page in reading order as a screen reader says it (`readingOrder`: headings with their level, text, pictures by their description – decorative ones passed over, ones without a description said and listed as a problem – and the other blocks by their name and words). "Чети" reads it aloud with the system's voice (and moves on without one), "Назад" / "Напред" step through it; the place is outlined in the preview ("Посетителят е тук: …") and marked in the written transcript, whose lines go there too.
- Every problem is a button that selects its block.

### Paint mode

- The third mode of the editor ("Рисунка", `?mode=paint`, `src/paint`): paint straight over the site, or paint pictures for it – illustrations, logos, backgrounds, icons – and put them on the page. The tools are on the left, the painting lies on the desk in the middle, the way to the site on the right, under "Къде рисувате": "Върху сайта" or "Отделна снимка".
- Nine tools (native radio buttons with names): brush (seven brushes: soft brush, pen, pencil, marker, calligraphy, spray, neon), line (straight, wave, dashed, arrow, zigzag), shape (circle, rectangle, triangle, star, hexagon, pentagon, diamond, heart, arrow; outlined or filled), burst, bucket, text (typed or dictated, in four fonts), select, eyedropper and eraser. Colour (the picker and swatches: the site's theme colours first), size, opacity, mirror painting, undo and redo (also Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y; up to 160 MB of steps), zoom and clear (after a confirmation, undoable).
- `PaintEngine` keeps the painted layer and its history and draws the view only when something changes: the layer over its background (or a light chequer when it has none), the line or shape before it is let go, the selection with its eight handles and the keyboard's cursor. Pointer Events with every coalesced point and the pen's pressure; `touch-action: none` on the painting.
- Selections: drag a box to lift a piece; drag it or its handles, or use the arrow keys (Shift + arrows resize); "Сложи", "Копирай", "Изрежи", "Изтрий", "Откажи" in a strip over the painting, and Enter, Escape, Delete, Ctrl+C, Ctrl+X. Pictures come in by "Добави снимка", by pasting (Ctrl+V; a copied piece too) and float until they are placed.
- The keyboard paints too: "Курсор за рисуване" is a real button on the painting; the arrow keys move it (Shift a big step, Alt one pixel) and its place is announced ("820, 460 – в средата"); Space lowers and raises the brush and the eraser (the arrow keys paint meanwhile); Enter acts where the cursor is – once for the bucket, the burst, the text and the eyedropper, twice (start, end) for a line, a shape and a selection; Escape cancels.
- What is on the painting is said in words (the cursor's description and the text under the painting, `describePainting`): "Рисунка 1600 на 900, бял фон. На нея: 2 щриха; 1 кръг, 2 звезди; текст „Добре дошли!“. Цветове: червено, синьо."
- Three live tools paint over time (`src/paint/live`): "Частици" (a swarm around the pressed pointer, the keyboard cursor with Space, or the hand), "Ръка" (paints with the chosen brush; by a pinch of the thumb and the index finger – down below 0.32 hand sizes apart, up only above 0.5, so a line does not break at the edge – or, with "Пръст", any hand but an open one, seen in two frames in a row; the point between the two fingertips is followed through a One Euro filter (steady at rest, quick when moving; "Изглаждане" 0–100 %), only the middle of the camera's picture reaches the painting's edges ("Колко да движите ръката"), and the line is drawn as curves between the middles of the readings, so a few readings a second leave no corners; the ring on the painting widens while the fingers are apart; the hand's bones and the pinch are drawn over the camera's picture, green while painting; "Вдигни писеца" too) and "Глас" (a voice paints where the hand, the pointer or the cursor is – louder is thicker, a lower tone warmer –, or bursts on a loud sound). The mood read from the face colours the particles and the voice ("Цветът следва настроението"). Each stroke, swarm or burst is one step of the history.
- "Камера и глас" under the tools turns the camera and the microphone on and off (buttons with `aria-pressed`), says their state and problems in words (no permission, no device, not in this browser), what the camera sees ("Ръка: юмрук", "Настроение: радост") and announces the hand coming and going. The camera's picture is a mirror for the eyes only. The picture and the sound stay in the browser.
- MediaPipe (`@mediapipe/tasks-vision`, Apache-2.0) loads only when the camera is turned on. The camera asks for up to 60 frames a second, and the face is read only for the tools that paint in the mood's colour, so the hand is followed faster. Its runtime and the hand and face models are served by the studio from `/vision` (`scripts/vision-files.mjs` copies the WebAssembly from the package and downloads the models once, checked against their SHA-256, before `vite` and `vite build`; without them the camera says it is not available).
- Over the site ("Върху сайта", `src/paint/site`; the first choice when the page has sections, then the one used last in the project, `ssb.paint.surface.<id>` in `localStorage`): the page itself lies under the painting – rendered like the preview at 1280 px but without its drawings, in a frame that runs no scripts and is `inert` – and the painting is as wide as the desk and as tall as the page. Every section at the top of the page keeps the band of the painting over it as its `drawing`; the parts in no section (the menu, the footer) are hatched, and what is drawn there is not kept (said under the button). "Запази върху сайта" uploads only the bands that changed (PNG with a transparent background), takes the drawings of wiped sections away and applies all of it with `updateProps` as one step ("Рисунка върху сайта"); leaving the surface or the mode keeps it too. Opening the mode puts the sections' drawings back onto the painting. The keyboard's cursor says which section it is in ("800, 440 – в секция „Блогът на Мария“"), and the text under the painting how many sections there are and how many have a drawing.
- Paintings of their own are kept per project in IndexedDB (`ssb-paintings`: a list and every painting with its layer as PNG and its actions), a moment after every change ("Запазено в този браузър."); several per project, each with a name, a size (presets from a large picture to an icon) and a background (a colour, or none for logos and icons), opened, started and deleted (after a confirmation) in the side panel; "Изтегли" saves the PNG.
- "Сложи в сайта" uploads the painting (`POST /projects/{id}/media`; WebP, or PNG without a background) and asks for its description – required unless "Само за украса" – with "Предложи описание" (AI, `POST /assistant/alt-text`, given the site's name and the painting's description). It goes into the selected picture block (or the one it went into before) with one `updateProps`, or in as a new picture with one `insert` (where "Добави блок" would put it); one step to undo, selected and announced. Afterwards the button reads "Обнови в сайта".
- Under `vite dev` the dev server keeps uploaded pictures in memory and answers them under `/media/…`, so pages hold short addresses and the sandboxed preview can show them (tests keep data URLs).
- Drawn things (`src/paint/drawings`): pictures made of strokes that stay things of their own over the painting – what the assistant draws (`Drawing` of @ssb/paint). The engine draws them over the layer, keeps them in every history step (adding, moving, sizing, turning, restyling, removing and "Вкарай в рисунката" are one step each), shows the selected one with a dashed box and corner handles, and puts them into the file for the site, the download and the section pictures. The "Избор" tool grabs one anywhere inside (a corner of the selected one sizes it). "Нарисувани неща" in the tools lists them as buttons (name, where it is and how much of the width it takes, in words; `aria-pressed` for the selected one); on a button the arrows move it (Shift further), + and − size it, R turns it, Delete removes it, and buttons do the same, with the style (Скица, Контур, Илюстрация) and "Вкарай в рисунката"; every change is said. They are kept with a painting of its own (`drawings` in IndexedDB, checked with `drawingSchema`); over the site they go into the pixels when the drawing is kept in the sections, since a section keeps a picture.

### Blog editor (A25)

- "Блог" in the project navigation lists the posts as a table (each title is the row header and a link): the state in words with its date ("Насрочена за 1 март 2027 г. в 10:00", "Публикувана на …", "Чернова" – never colour alone), the categories and the last change. Radio buttons show one state at a time and say how many posts are shown. "Нова публикация" starts a draft and opens it; deleting asks first, and focus goes to the post in its place. API draft 0.11.0; the mock keeps posts with versions and publishes a scheduled post when its time comes.
- The post editor (TipTap, loaded only on its page) has the title, the text, and a formatting toolbar: a WAI-ARIA toolbar with one Tab stop, the arrow keys, Home and End between its buttons, `aria-pressed` on the styles that are on where the cursor is and `aria-keyshortcuts` on every one (heading and subheading, bold, italic, lists, quote, link, picture, undo and redo, then voice command, dictation and the punctuation clean-up). The text is a `textbox` with the word count and the keys in its description; a list of the keys is under it.
- Links: Ctrl+K or the toolbar opens a dialog for the address (checked: web pages, email, phone, the site's own paths; "primer.bg" becomes "https://primer.bg"), with words of its own when nothing is selected. The selection is taken from the browser when Ctrl+K is pressed, so quick fingers and voice software that press keys link the right words; what the dialog changes is fixed when it opens.
- Pictures: "Снимка" opens a dialog with "Избери снимка" (photos go to at most 1600 px), the description – required unless the switch "only decoration" is on –, "Предложи описание" (AI, `POST /assistant/alt-text`; the author reads and corrects it) and "Сложи снимката"; the cursor then goes on below the picture. On a selected picture the same button changes its description. A post with a picture without a description cannot be published: "Публикувай" opens that picture's dialog instead and says why.
- Saving: by itself 1.5 s after the last change, at once with Ctrl+S, on top of the version it was loaded at. A newer version elsewhere is a conflict, never overwritten: "Запази моята версия" or "Зареди другата версия". Without a connection it waits and saves when the connection is back. Screen readers hear problems (a conflict at once) and when saving works again, not every "Записано". Leaving with unsaved changes asks first.
- Publishing: now, or at a date and time in the future ("Насрочи…"), back to a draft, or the scheduled time cancelled; the preview shows the post as a page of its own in a frame without scripts. Categories (up to 10, offered from the blog's other posts), a short description and the post's address, which follows the title until it is written by hand and stays once the post has been online.
- Dictation (the browser's speech recognition, continuous until "спри диктовката"): punctuation said aloud ("запетая", "точка", "въпросителен знак", "отвори кавички", "тире"), "нов ред", "нов абзац", a capital after the end of a sentence, a space where the text needs one; each phrase is announced. "Подреди пунктуацията" (AI, `POST /assistant/clean-text`) tidies the paragraph or the selection – only when the answer has exactly the author's words, else nothing changes.
- Voice commands (Alt+M or the toolbar button; `postGrammar` of @ssb/voice): "диктувай", "заглавие", "подзаглавие", "обикновен текст", "удебели", "курсив", "списък", "номериран списък", "цитат", "добави снимка", "предложи описание", "сложи снимката", "преглед", "запази", "публикувай" (asks, then "да" or "не"), "отмени", "повтори", "затвори", "помощ". While a dialog is open only its commands work. The answers are announced and, with "Отговаряй с глас", said aloud – never while dictating, when the microphone would write them.

### Improve with AI (A23)

- Next to "Превърни в блокове", "Подобри с изкуствен интелект" (optional, off without a connection, with a sentence on what it does) opens a modal dialog. The studio drafts the page with its pipeline, draws the sheet as a PNG (half size, `sketchPicture`; SVG where no canvas can draw) and sends both, with the block catalogue, to `POST /projects/{id}/sketch/improve` (API draft 0.10.0).
- The answer goes through `checkImprovement` of @ssb/sketch: anything that is not a valid page is refused as a whole and said in words ("…не отговаря на правилата на блоковете… Нищо не е променено.").
- A valid answer shows as "Предложение" (focus moves to it): how many changes, each in words ("Блок 2: „Текст“ става „Заглавие“."), why (the model's notes), and the two outlines side by side, "Вашата чернова" and "С поправките", with changed and new blocks bold and marked in words. "Приеми поправките" or "Остави черновата" then puts the blocks on the page where the sketch is, like "Превърни в блокове".
- Problems (the model not available, no connection) are said with "Опитай пак" and "Остави черновата"; Escape closes and focus returns to the button. The mock answers with the stand-in rules and their notes.

### Photo of a paper sketch (A22)

- In the side column of the sketch page, "Рисувате на хартия?" opens a modal dialog: tips for the photo (the whole sheet from above, in good light, on a darker table; a dark pen; the legend's signs), "Снимай с камерата" (on touch screens: `capture="environment"`) and "Избери снимка" (JPEG, PNG, WebP). The file inputs are hidden behind real buttons, so Tab and screen readers meet only the buttons.
- The browser turns the photo the right way up and makes it at most 2400 px a side as a JPEG (`preparePhoto`, `src/api/photo.ts`), then sends it to `POST /projects/{id}/sketch/photo` (API draft 0.9.0); the answer is checked with `sketchSchema`. While it reads, "Разчитам рисунката…" is a status; then focus goes to "Какво намерих": the photo, the strokes found (a picture hidden from screen readers) and the same in words ("Намерих листа и 20 знака на него." and the sheet's description).
- "Сложи на листа" puts the strokes on the sheet in one step to undo, with new ids; when the sheet already has a drawing, two radio buttons choose "Замени я със снимката" or "Добави снимката към нея". From there it is a drawing like any other: correct it and "Превърни в блокове".
- Problems are said in words with a heading that takes focus: the wrong kind of file, over 12 MB, not a photo, the service not available, no connection; "Опитай пак" sends the same photo again where that can help.
- The mock API forwards photos to the real service when `VITE_VISION_URL` is set (services/vision/README.md), else it answers the sample blog drawing.

### "Опиши страницата" (A24)

- `describePage()` of `@ssb/a11y` decides what a description says, in reading order and without AI; `src/editor/describe/describePage.ts` gives it the words from the translations (`editor.describe.*`), so it works offline, in Bulgarian and English. The summary says the page's parts ("секция „Начало“", "меню с 3 връзки: …"), how many blocks of each kind it has, its main heading and what to fix (from the blocks' accessibility rules: images without a description, buttons that lead nowhere, skipped heading levels, …). "Подробно" adds every part: "Част 2 от 3: секция „Последни статии“. В нея първо има …, после 3 колони една до друга – колона 1: …".
- Every block type has its own words (an image by its description, a button by where it leads – email, phone, a section, another site –, a menu with its links, columns column by column, blocks that do not show on every screen); a type without words of its own says its name and what it shows.
- Alt+O anywhere in the editor, or "Опиши страницата" in the top bar (`aria-keyshortcuts`), opens a modal dialog: "Кратко" / "Подробно" (radio buttons, remembered), the text (the dialog's accessible description, so a screen reader reads it on opening), "Прочети на глас" / "Спри четенето" (the system's voice, in parts of up to 200 characters, `src/editor/describe/readAloud.ts`), "Копирай", and two switches kept in `localStorage` (`ssb.describe`): "По-естествен език (с изкуствен интелект)" and "Чети на глас веднага щом се отвори".
- With "По-естествен език" the studio sends its description to `POST /projects/{id}/assistant/describe` (API draft 0.8.0) and shows the answer in paragraphs with a note that the AI wrote it. The plain description stays when the AI fails, says nothing or is far longer, and offline; each text is asked for once.
- A changed description (another level, the rewrite) is announced, or read aloud when people were listening; the voice commands "опиши страницата" and "опиши подробно" say it too.
- The dialog is a notebook (`Notebook.tsx`, `notebookPages.ts`): the description is its first page, and the pages after it hold every instruction of the editor – "Как се рисува" (the legend of drawn signs, six to a page), "Инструментите на скицата" (each tool and what it does), "Жестове с молива", "Гласови команди" and "Клавиши" (tables, split over pages). It always opens on the first page. "Предишна" / "Следваща" (`aria-disabled` at the covers, so the focus stays), Page Up / Page Down, the arrows where no control needs them, and Ctrl+Home / Ctrl+End turn the pages; the chapters open from index tabs (`nav` "Глави на тефтера", the open one with `aria-current` and a mark). Each turn is announced ("Страница 2 от 11: Как се рисува (1 от 3)."); when the focus was on the page that turned away it goes to the new page's title. The page turns over in 3D, not without motion.

### Sketch test set (A21)

- `/lab/collect`: collecting drawings from people for the accuracy report. Nothing starts without the consent (anonymous code such as p482, drawings stay on the device until downloaded, any drawing can be skipped, stopping keeps nothing); an optional "my hand sometimes shakes". Then 18 tasks, one per screen with focus on its heading: every shape of the recognizer twice on a small pad, and two pages from a description (a blog home page, two columns) on a whole sheet. The finished session is kept in IndexedDB (`ssb-lab`) and can be downloaded as a test set file.
- `/lab/label`: every drawing of the sessions in this browser and of loaded files, one at a time, with a picture of it (described in words), what the recognizer sees and, for shapes, the kind to confirm or "remove"; for pages, the expected blocks as an outline (one block per line, two spaces per level, checked against the block types) that "Попълни с това, което вижда програмата" can fill. Only checked drawings go into the downloaded file for `packages/sketch/test-set/`.
- The report itself is made by `pnpm --filter @ssb/sketch evaluate` (docs/accuracy).

### User testing (Phase 3)

- `/lab/session`: the facilitator's page (docs/user-testing). A session per participant (anonymous code, assistive technology, device); for each of the five tasks a timer (a `role="timer"` that is not read out every second, a start/stop button with `aria-pressed`; the time comes from timestamps, so it stays right when the tab sleeps), buttons that count errors and requests for help (each says the new count), the outcome and notes; the SUS questionnaire as ten groups of radio buttons with the score (0–100) and a word for it once all are answered; quotes. Saved sessions (localStorage `ssb.lab.usability`) are a table with the plan's measures – median time to a first site, errors and requests for help per participant, mean SUS – and download as CSV for docs/user-testing/results.md.

### Voice control (A20)

- A microphone button in the editor's top bar (only where the browser recognizes speech): a tap or Enter listens for one phrase, holding it (mouse, finger, Space) listens until it is let go; holding Alt+M anywhere in the editor does the same. It is pressed (`aria-pressed`) while listening.
- The "Глас" tab of the settings panel: what was heard and the answer, "Слушай постоянно (без ръце)" (continuous listening that starts again when the browser ends it, until "спри да слушаш"), "Отговаряй с глас", a field for typed commands (the same commands without a microphone or in Firefox and Safari) and the table of commands.
- `VoiceController` (in the editor page) listens with `@ssb/voice` in the studio's language (bg-BG or en-US), parses up to three guesses of the recognizer and runs the command with `runVoiceCommand` (`src/editor/voice/voiceCommands.ts`): 27 commands through the same operations as the mouse and keyboard (add, delete, move, text size, colours with a contrast warning, alignment, bold, undo, redo, selection in reading order or by kind, describing the page or the block, the preview device, save, publish, help). Publishing asks first and needs "да". Words that are no command go to the assistant (its chat opens), or the answer says how to ask for help.
- Every answer is announced (new selections are already said by the selection announcer) and, with "Отговаряй с глас", spoken with the system's voice for the language when there is one.
- "опиши страницата" says the short description of the page and "опиши подробно" every part (A24, below).

### Accessibility pass (A19)

- Accessibility settings (`src/display`): "Достъпност" in every header opens a modal dialog with five switches: large buttons and text (root text 18 px, targets of at least 48 px, bigger switches and checkboxes), high contrast (black on white, black borders, selected items black on yellow), an easier-to-read font (Andika, SIL OFL, with Cyrillic, and more space between letters, words and lines), no motion, and plain language. Each is a data attribute on `<html>` (`data-targets`, `data-contrast`, `data-font`, `data-motion`) styled in `styles/display.css`; the choices are kept in `localStorage` (`ssb.display`) and applied before the first paint. The system's `prefers-contrast: more` and `prefers-reduced-motion: reduce` turn the matching modes on too (shown as on and locked, with the reason).
- Plain language (`src/i18n/locales/plain`): simpler texts for about 90 keys (jargon such as layers, inherited values, SEO, DNS, webhooks), laid over the usual texts while the mode is on; a test keeps their keys and placeholders in step with the usual texts.
- Every settled choice in the block settings and the theme is said in words after 0.5 s ("„Подравняване“ на „Заглавие“: В средата."), so arrowing through a list says only the last choice; typing is not announced.
- Focus that would be lost goes to the part it was in (`components/focusRescue.ts`): parts marked `data-focus-fallback` (the layers tree, the editor panels, the management panels, the assistant) get focus back on their current item or heading when the focused element disappears (undo, a removed row, a dialog whose opener is gone); elsewhere focus goes to `<main>`.
- "Публикувай" in the editor saves what is not saved, then publishes; the result (the address, or why nothing went online and a retry) is a dialog. The button stays focusable while it works (`aria-disabled`).
- The editor's top bar is a named banner ("Лента на редактора"), so it differs from the header of the site in the preview.
- `/accessibility` (everyone): the accessibility statement – aim, status, known gaps and their alternatives, the settings, the editor's keys, how it is checked – with a form to report a problem (`POST /feedback`, API draft 0.7.0).
- Layout fixes found by the reflow tests: header tools, segmented controls, buttons and card grids wrap at 320 px and with large text.

### Assistant (A18)

- The connected snail handles chat, website changes and paintings through the same text/speech conversation. The mock forwards the authenticated page snapshot/version and the selected block to the server; a named header/background/layout request never recolours the selected animal. Page changes remain proposals to Accept/Discard/Undo. A disputed image is a preview with explicit Add to canvas, so a reviewer failure does not lose its pixels or replace the current layer.
- The chat microphone sends the recognized phrase as the prompt, without fuzzy website-command substitutions. Newly finished replies can be spoken once. Settings → Editor → Snail voice lists device voices, handles asynchronously loaded voices, remembers the chosen URI, previews it, and switches replies on/off. Recognition pauses during synthesis and hands-free listening resumes afterward; stale recognition callbacks and microphone echoes are ignored. Text remains available when a voice is missing.

- The chat takes the place of the sections in the strip beside the site (`AssistantWindow`, the Dock's `cover`), with the strip's width – which its edge changes as for the sections – and its whole height. It is opened by the button with the snail (named "Попитай асистента", the picture alone) in the bottom right corner of that strip – the right one, or the left one when every section is there (`cornerSide`); a folded strip opens for the chat and folds again after it. The chat is a region named by its heading "Асистент"; opening it puts focus in the message field, and Escape or "Затвори чата" brings the sections back with focus on the button (`aria-expanded`, `aria-controls`). The sections stay behind it, so their tools keep running. The conversation is kept in the assistant's store, so it stays while the chat is closed or moves to the other strip, until the editor is left; voice opens it too. The snail's pictures are decoration (`alt=""`): who speaks is said in words, hidden from the eyes, while the eyes see the side and the colour of the bubble. While the answer has not started, three dots move next to the snail (hidden from screen readers; the status says it in words); not with reduced motion. The snail is drawn from the sheets in `src/art/snail` (`snailMoves.ts`: eleven sheets of 4 × 4 frames and the moves made of them; `<Snail>` plays moves or shows one of sixteen feelings). It shows what the assistant does (`snailMood.ts`): thinking, talking, painting, dipping the brush while a picture is made, sad after an error, sleepy offline; after the work, joy (a drawing) or a calm breath (words); thumbs up, a shrug or "oops" for Accept, Discard and Undo, hiding in its shell for Stop, turning around when the chat opens. The hello waves; each answer's snail points at a proposal, is proud of a drawing, else smiles. On the button it crawls in and waves, and falls asleep after three minutes with nothing happening, waking with a start when the pointer or focus comes. Moves end on a still frame; only a move for work going on loops, while it lasts. With less motion every snail is a still frame.
- People write a request (Enter sends, Shift+Enter is a new line) or, while the conversation is empty, press one of four suggestions ("Направи текста по-голям", "Добави форма за контакт", "Добави снимка под заглавието", "Добави раздел „За мен“").
- The chat uses the AI SDK's `useChat` with `DefaultChatTransport` against `POST /projects/{id}/assistant/chat` (API draft 0.6.0), sending the open page's id and version and the studio's language. Answers stream in word by word.
- The finished messages are a `role="log"`; an answer still streaming is shown next to it but hidden from screen readers, so they hear each answer once, whole, instead of every word. "Асистентът пише…" is a status while it works; the round send button turns into "Спри".
- A proposal (`data-proposal` part: page operations and the page version) is checked with `operationSchema` and the blocks' rules (`checkOp`) and shown three ways: in the preview the page shows the proposal with each added or changed block outlined in green and labelled "Предложено: …" (solid line, words, not colour alone), a note above the preview says so, and in the message a list in plain words ("Ще добави „Снимка“ под „Заглавие, ниво 1: Блогът на Мария“.").
- "Приеми" applies the operations through the editor store as one undo step and moves focus to "Отмени", which undoes just that step while it is the last one (Ctrl+Z works too). "Откажи" drops it; the page never changed. A proposal that no longer fits the page (e.g. its block was deleted meanwhile) says so and cannot be applied.
- Offline (browser events) and failures (any error answer) are said in an alert; failures offer "Опитай отново". Sending is off while offline; the editor itself never depends on the assistant.
- Drawing: asked to draw ("нарисувай ракета горе вдясно", by chat or voice), the assistant answers with `data-drawing-start` (name, style, place, size), each stroke as a transient `data-stroke` (points on the 0–100 grid as text, one of the seven brushes, colour, width, fill) and the whole drawing as `data-drawing` (kept in the conversation); `drawingParts.ts` checks them. `drawingConductor` opens the paint mode if needed (`paintBridge`: the engine signs in once its painting is ready), places the drawing in the part of the painting in view (`placeBox`), and draws each stroke as it comes at a hand's speed: the snail (`snailPen.ts`, seen from above and turned any way) crawls to where each line starts and paints it with the tip of its brush, stands thinking (or dipping its brush while a picture is made) while it waits, and after the last stroke hops for joy and goes into its shell (all at once, without the snail, with less motion); the whole drawing then becomes a drawn thing – selected, the select tool chosen – and is said ("Готово: „Ракета“ е нарисувана горе вдясно, 34 % от ширината. Можете да я местите."). An answer stopped early keeps what was drawn. The answer shows "Нарисувах: Ракета" with its style and "Нарисувай пак" / "Изтрий рисунката". Styles: a sketch, an outline, an illustration, or any style in words (`custom` with the words). Changes of drawings ("премести ракетата наляво", "направи котката по-голяма", "оцвети слънцето в жълто", "изтрий ракетата") come as `data-drawing-change` and are said. The request sends the painting's size and its drawings (`canvas`).
- The hand moves drawings too: with "Ръка", putting the pen down (the pinch, or a closed hand) on a drawing takes it instead of painting; it follows the hand (steadied like the pen) and stays where the hand opens – one step to undo; taking it and letting it go are said ("Ръката държи „Ракета“…", "Пуснахте „Ракета“ тук.").
- The voice reads words about drawings before the editor's grammar, which would take "по-голяма" for the text of a block: "премести ракетата наляво", "направи котката по-голяма", "завърти ракетата", "оцвети слънцето в жълто" change the drawing at once and offline (`drawingWords`); "нарисувай …" goes to the assistant, and offline the library draws what it knows.
- Without the real assistant, `src/paint/library` draws about 85 things people ask for (ракета, къща, котка, слънце…) from the lines of their Lucide icons (ISC; `svg-path-properties`, ISC, measures the paths) in the style asked for, and reads the place, size and style from the words; `drawingWords` reads changes in words. The mock uses both and streams the drawing like the agent.
- The mock (`src/mocks/assistant.ts`) stands in for B's agent: a few requests in Bulgarian and English found by keywords, answered with the same stream format and real operations.

### Management tab (A17)

- `/p/:id/manage` has a menu of panels at the side (a `nav` "Части на управлението", the open one with `aria-current="page"`; on phones it wraps above the panel) and the open panel with its own `h2` and tab title ("Екип – Моят блог – управление"). Each panel has its own address: `/p/:id/manage/forms`, `…/publishing`, `…/seo`, `…/domain`, `…/visitors`, `…/team`, `…/modules`, `…/advanced`.
- The panel slot (`src/manage/panels.ts`): every panel registers with an id, a translated name, an icon, a component, a place in the menu and, for a feature module (B9), the module's id. The menu and the routes are made from the slot, so a module adds its panel without touching the tab; a module panel shows only while its module is on (the "Модули" panel switches modules).
- Overview: online or not (an icon and words, never colour alone), the address, when it was last published, "Редактирай", "Преглед", "Публикувай" and how many form messages there are.
- Forms: the email that receives the messages (checked, saved with `PUT …/forms/settings`) and, for each contact form, its messages in a table with a caption, a search field with a live "Показани: 1 от 3." and "Изтегли като CSV" (UTF-8 with a byte order mark, so spreadsheet programs read Cyrillic).
- Publishing: where the site goes (its own address; other targets later), "Публикувай сега" and the history as a table; an earlier version comes back after a confirmation dialog.
- Search and sharing: title, description and sharing image of the home page with a counter under each field ("15 от 70 знака", "С 2 знака повече от 160"; saving waits until the texts fit), "keep out of search engines", and a preview of the search result. Saved with the page's version, so a change from another tab is not overwritten.
- Domain: the site's own address, and three steps to an own domain (`<ol>` with `aria-current="step"`): write the domain, add the DNS records (a table with a copy button per value), check; then "Сайтът работи на …" and removing it after a confirmation.
- Visitors: 7, 30 or 90 days; a bar chart (`role="img"` with a sentence: total, busiest day) and the same numbers as a table under "Покажи като таблица"; the most visited pages. Counted without cookies or IP addresses.
- Team: people with their roles (a select for each one but the owner), removing after a confirmation, invitations by email with a role, cancelling an invitation.
- Advanced: API keys (the whole key is shown once in an alert with a copy button, then only its last letters), webhooks (https address and events), connected services marked "Скоро".
- Every change is announced (`announce()`); loading says "Зареждане…" and a failure says so in an alert. Data comes from `src/api/manage.ts`; the mock (`src/mocks/manage.ts`) answers with sample messages, a publication history, domain checks that succeed on the second try and visits drawn from the project id.

### Guided wizard (A16)

- `/new`: one question per screen, "Стъпка 3 от 7" with a progress bar, "Назад" on every step (the first one leads back to the projects), no time limits. Questions: what the site is for (blog, portfolio, small business, organisation, event, personal page – big radio cards), its name, a few sentences, an optional photo (address and description; the description is required with a photo), one of the four accessible palettes of the theme editor, the template's optional sections (checkboxes), a contact form (yes/no and the email that receives the messages). A last screen shows every answer with "Промени".
- A blank site: the big coral button "Празен сайт" above the questions, as wide as the choices ("или отговорете на няколко въпроса" under it), makes the site with one press – no template and no question: `createSite()` with a blank purpose, the name "Моят сайт" (changed later in the settings), the first palette and the new, empty home page – and opens it in the editor at once, to build it with blocks, a sketch or paint.
- Each new step puts focus on its question; a problem is shown under its field, tied to it with `aria-describedby`, and focus goes to the field. Answers stay in `sessionStorage` until the site is made, so a reload loses nothing.
- Five templates in `src/wizard/templates/*.json` (blog, portfolio – also for a personal page, small business, organisation, event): pages in the page format with `{{name}}`, `{{about}}` and `{{year}}`, checked with `blockSchema` when loaded. `buildBlocks()` makes the same page for the same answers: the sections left out disappear with their menu links, the texts are filled in, the photo goes to the top with its description (or the photo block goes), and every block is marked `source: 'wizard'`.
- `createSite()` creates the project, puts the blocks on its home page with operations (`replaceOperations`), sets the palette with an `updateTokens` site operation and saves the form recipient (`PUT /projects/{id}/forms/settings`), then opens `/p/:id/ready`: "Сайтът ви е готов" with "Преглед", "Редактирай" and "Публикувай" (which shows the address).
- `/p/:id/preview` renders the home page with `renderDocument` in publish mode (the same HTML visitors get) in an iframe that runs no scripts, with the theme's fonts inlined.

### "Did you mean…?" (A15)

- A block is unsure when it came from a sketch (`meta.source: 'sketch'`) with `meta.confidence` below 0.6 (`src/editor/review/uncertain.ts`). Palette shapes always have confidence 1.
- Marked three ways, never by colour alone: in the layers tree an icon and the word "несигурно" (the item's name ends in ", несигурно"); in the preview a dashed outline with a label "? Снимка – проверете"; above the tree "N блока от скицата чакат проверка." with "Към следващия".
- F8 goes to the next unsure block and Shift+F8 to the previous one (also the button, `aria-keyshortcuts="F8"`): the block is selected, announced ("Несигурен блок 2 от 3: Снимка.") and focus moves to its review box.
- The review box in the settings panel says what the block was read as and how sure the program was, with "Да, това е „…“" (removes the doubt with `updateMeta`) and "Не, това е „…“" for each alternative that fits where the block is (its parent may hold it and it may hold the block's children). Changing the type removes the block and inserts a new one with the same id in the same place, keeping the props both types share (like a text) and the children: one undo step. Afterwards focus goes on to the next unsure block, or to the block in the tree.
- Logging people's choices to grow the test set (optional in the plan) is left for later, with consent.

### Template recorder (A12)

- `/dev/templates`, only in `pnpm dev` (the route is left out of production builds). A 600 × 400 pad: draw one symbol, pick what it is meant to be, and the page says what the recognizer makes of it ("Разпознато: Правоъгълник (87 %). Други възможности: …").
- "Запази като „…“" keeps the cleaned strokes as a sample in localStorage (`ssb.sketch.samples`); the list shows how many the program's own templates recognize correctly and which mistakes they make (the baseline accuracy of the plan), and the samples can be removed or downloaded as JSON for the test set.
- `recognizerWithSamples()` gives the recognizer with the program's templates plus these samples, for converting sketches in this browser (A14).

### Design system (after Phase 1)

- `src/styles/tokens.css` holds every colour, font, size, radius, shadow and motion value as a custom property; the other files only use tokens. The contrast of each text and UI colour is written next to it (AA or better on white and on the page background).
- The palette is warm: red `#FF5A5A`, orange `#FF8B5A`, amber `#FFA95A` and gold `#FFD45A` (the brand gradient), warm greys, and the ink `#2A1205`. The four brand colours are light, so text on them is always the ink (at least 5.8:1); brand-coloured text on white uses `--brand-700` (`#C0362C`, 5.5:1) or darker, and focus rings the maroon `#7A1F12`.
- Inter Variable for the interface, Manrope Variable for headings (self-hosted, OFL, docs/fonts.md); Manrope's Bulgarian letter forms are off (`font-feature-settings: 'locl' 0`) wherever it is used.
- Icons come from lucide-react, always `aria-hidden` and next to a visible or hidden word. Where a word is hidden on narrow screens (device switch, undo and redo in the editor top bar, the user's name in the header), it stays in the page as the accessible name.
- Animations (`.enter`, `.enter-stagger`, pop-in, the sketch on the login page, the demo of the start page, sections that slide in while scrolling, the pulsing save dot) only decorate; `prefers-reduced-motion: reduce` turns all of them and every transition off. Scroll animations move sections but never fade them, so text is always readable.
- Moving to another page plays a page transition (`components/pageTransitions.ts`, `styles/transitions.css`): the browser's view transitions, started for every link, form and redirect that leads to another path; the old page steps back and the new one is painted over it with a brush, while the name and the menu stay in their corners. A change of the query only, a form shown again on its own page, less motion or a browser without view transitions change the page at once.
- Login and registration use `AuthShell`: the form first in the page, the product story next to it on wide screens and after it on phones.
- In `pnpm dev` the dev server answers `/media/*` with drawn placeholder pictures (`src/mocks/media.ts`) until media storage exists.

## Done when

A1 Studio shell:

- You can register and log in (mocked), see the project list and open the editor frame.
- An axe scan of every route shows no violations: `pnpm --filter @ssb/studio e2e`.
- The editor frame has a top bar (project name, undo/redo, device switch, Publish), a left panel (layers / add block), the page preview in the centre and a settings panel on the right.

A2 Live preview:

- Changing the page in the store updates the preview at once; clicking a block selects it; the preview equals the published HTML apart from the editor markers.

A3 Layers tree:

- The whole page can be explored, selected, renamed and deleted without a mouse (keyboard tests with Testing Library and Playwright). Manual check with NVDA or VoiceOver still to do.

A4 Properties panel:

- All blocks are editable with no block-specific panel code: a test maps every prop of every block to a control.
- Every control has a label (checked for every block) and works by keyboard (Playwright edits a heading by keyboard and runs axe with the panel open).

A5 Colour picker:

- Contrast and "fix it" are unit-tested with known colour pairs in `@ssb/a11y`.
- The picker works without a mouse: radio buttons, the picker sliders and all code fields by keyboard (Testing Library and Playwright, with axe on the open picker).

A6 Moving blocks:

- Every move works by mouse (tree and preview, Playwright), by keyboard (Alt + arrows, buttons, "Move to…") and by touch (dnd-kit touch sensor; manual check on a phone or tablet still to do).
- Unit tests cover invalid targets: a column outside columns, a footer in a section, a heading in a heading, a block inside itself, the page itself, places that do not exist.

A7 Responsive views:

- The blog fixture is laid out at 1280, 768 and 390 px with no sideways scrolling, columns side by side on wide screens and stacked on phones (Playwright, with axe).
- A style set in the phone view changes phones only and can be reset to the inherited value. That per-view changes survive a reload is checked with autosave (A8).

A8 Undo, redo and autosave:

- Property test (fast-check): random operations, some grouped like typing, undone all give back the starting page and redone all the edited page.
- Playwright: going offline and back loses nothing; a tab closed offline gets its changes back from IndexedDB; a phone-only change is still there after a reload; Ctrl+Z and Ctrl+Shift+Z work in the browser.

After Phase 1:

- Playwright: two tabs change the same page and the second keeps its change on the new version; a block from the library is added by keyboard; a block moves with a finger (touch events); accessibility-tree snapshots of the top bar, the layers tree, the settings and the move dialog. The rest is in docs/a11y-manual-checks.md.

A9 Theme editor:

- Changing the primary colour changes every block that uses it: primary buttons, the text and border of secondary buttons (Playwright).
- A preset applies in one click and undoes in one step; every preset passes AA on every colour pair (unit test); a web font loads in the preview and the theme is still there after a reload.

A25 Blog editor:

- Unit tests: addresses from titles (the Transliteration Act, "България"), dictation with spoken punctuation, the words a clean-up may not change, the text of a post, categories, links, the mock API (versions, conflicts, scheduling, pictures, the AI stand-ins), the post editor's helpers on a real TipTap editor (formatting, pictures and the cursor below them, links, the browser's selection, pictures without a description), saving and its announcements, the voice commands; the list and the editor as whole pages (publishing and scheduling, pictures with a suggested description, decorative pictures, a picture opened to be described before publishing, links, categories, the preview, the clean-up and its refusal, both ways out of a conflict, dictation, voice commands with the button and with Alt+M).
- Playwright: a post written, illustrated and published by keyboard alone and by voice alone, scheduling by keyboard, axe on the list, the editor and every dialog, no sideways scrolling at 320 px; both blog pages in the axe scan of every route.

A23 Improve with AI:

- Unit tests (packages/sketch): the catalogue, every kind of refused answer, the differences of two outlines, the stand-in rules, the SVG; the evaluation with the stand-in and with a broken model (every answer refused, the drafts kept).
- Unit tests (studio): the whole dialog – a proposal accepted and the page built in the editor, no changes, a refused answer, the model not available and asking again, Escape and focus – the API client against the mock, the marks of the outline, the count of blocks, the SVG picture.
- Playwright: by keyboard with axe on the proposal, the page built from it, Escape, 320 px.

A22 Photo of a paper sketch:

- Unit tests: preparing the photo (as it is where the browser cannot decode it, upright and at most 2400 px), the API client against the mock (401, 404, 413, 415, an answer that is not a sketch, forwarding to the service and the service not there), the dialog (tips, choosing a photo, the outcome with focus, placing in one undo step, replacing or adding, problems with a retry, Escape), placing and naming problems.
- Playwright: the whole way by keyboard (the button, the file chooser, the outcome, "Сложи на листа", focus back, the page made from it) with axe on the choice and the outcome; no sideways scrolling at 320 px.
- The vision service itself: pytest in services/vision and its image in CI.

A24 "Опиши страницата":

- Unit tests: the description engine with test words (packages/a11y); the studio's words for every block type in both languages, the summary and the parts of the sample blog, issues, empty parts, visibility, where buttons lead, the fallback for unknown types; the dialog (Alt+O, levels remembered, read aloud and stop, no voice, read on opening, the AI rewrite, failure and offline, copy); reading aloud (newest reading wins); the mock rewrite and its API.
- Playwright: Alt+O, short and detailed with axe, the arrow keys between the levels, read aloud and stop with a stand-in voice, the AI rewrite with axe, focus back on the button, no sideways scrolling at 320 px; "опиши подробно" by voice.
- With a blind user: docs/a11y-test-protocol.md, step 5.

User testing:

- Unit tests: the SUS score (also the textbook values 0, 50, 100), its words, durations, the running timer, median and mean, the summary, the CSV, storage; the whole session in the page (a timed task, counted errors, the SUS, saving). Playwright: axe on the page with a running session, reflow at 320 px.

A21 Sketch test set:

- Playwright: a box drawn with the mouse is saved, the session downloaded, labelled and downloaded as a test set file; axe on both pages; reflow at 320 px.
- Unit tests: tasks, anonymous ids, IndexedDB storage, labels applied and removed drawings left out, consent first, skipping to the end, loading files (and refusing other files), the outline check and filling it from the program.

A20 Voice control:

- Playwright with a stand-in for speech recognition: 24 spoken commands in a row, each with its answer (more than the 20 the plan asks for); the voice button by keyboard (Space held, Enter once); Alt+M held; the Voice tab with axe.
- Unit tests: the parser with misheard words in both languages (packages/voice), every command in the editor, the controller with a fake recognizer (tap, Alt+M, hands-free restart, no microphone, typed commands without speech, the assistant for other words), `describePage`.
- Manual check on at least two systems and browsers: docs/voice.md.

A19 Accessibility pass:

- Playwright: axe on every route (now with the statement, the wizard's end, a second project and the template recorder) and on the delete, move, publish and settings dialogs; axe in each accessibility mode and in forced colours; the whole flow wizard → edit → publish → form messages with the keyboard alone (Tab to every control); reflow at 320 px on every page, also with large text; settings by keyboard, remembered after a reload; system wishes followed.
- Unit tests: preferences (storage, broken values, attributes), the store (apply, plain language, system wishes), the dialog, plain texts (keys, placeholders), the settled announcer, focus rescue, publishing (save first, failure, offline), the statement and its form.
- CI runs the browser tests ("Browser tests with axe"); the manual protocol is docs/a11y-test-protocol.md.

A18 Assistant:

- By keyboard only: open the tab, write a request, see the proposal in the preview and in words, accept it, undo it (Playwright, with axe on the open proposal and the offline state).
- The words for every kind of operation, the checks of a proposal, the mock's answers, accepting, discarding, a proposal that no longer fits, failure with retry and offline are unit-tested.

A17 Management tab:

- Every panel opens from the menu and has no axe violations (Playwright); the domain steps, the confirmation dialog and the menu work by keyboard only.
- The panel slot shows a module's panel only while the module is on; filtering the messages, the CSV file, the character counters, the domain steps and the busiest day are unit-tested; every panel's main flow is tested against the mock API.

## Out of scope

- Storing data and sessions: `services/api`.
- Turning pages into a published site: `services/build` and `services/deploy`.
- The page format and the blocks: `packages/schema` and `packages/blocks`.

## Commands

- `pnpm --filter @ssb/studio dev`: studio with the mock API on http://localhost:5173
- `pnpm --filter @ssb/studio test`: unit and whole-app tests (Vitest, happy-dom)
- `pnpm --filter @ssb/studio e2e`: Playwright + axe in Chromium (once before: `pnpm --filter @ssb/studio exec playwright install chromium`)
- `pnpm --filter @ssb/studio api:generate`: regenerate `src/api/openapi.gen.ts` after changing `docs/api/openapi.yaml`
