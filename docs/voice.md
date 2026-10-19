# Voice control

The editor can be controlled by voice (A20), without AI for the commands: `@ssb/voice` finds the
command in what speech recognition heard (packages/voice/SPEC.md explains the parser), and
`apps/studio/src/editor/voice` carries it out with the same operations as the mouse and the
keyboard, so every change is one undo step and is saved.

## How to use it

- **Tap** the microphone button in the editor's top bar (or press Enter on it) and say one
  command. **Hold** it (mouse, finger or Space) and it listens until you let go. Anywhere in
  the editor, **hold Alt+M** while you speak.
- **Hands-free**: the Voice tab of the settings panel has "Слушай постоянно (без ръце)"; the
  studio then listens until you say "спри да слушаш".
- Every answer is said to screen readers; "Отговаряй с глас" also says it aloud with the
  system's voice. People who use a screen reader can turn the spoken answers off.
- Without a microphone, or in a browser without speech recognition, the Voice tab has a field
  for typed commands: the same commands, the same answers.
- Words that are no command go to the assistant (A18), whose tab opens; offline the studio
  says it did not understand and how to ask for help.

## Commands (27)

| Say (Bulgarian)                         | Say (English)                         | What happens                                      |
| --------------------------------------- | ------------------------------------- | ------------------------------------------------- |
| добави заглавие, сложи снимка           | add a heading, insert a picture       | Adds a block into or after the selected one       |
| изтрий, махни снимката                  | delete, remove the picture            | Deletes the selected block (say "отмени" to undo) |
| премести нагоре / надолу                | move up / down                        | Moves the selected block one place                |
| направи текста по-голям / по-малък      | make the text bigger / smaller        | One step on the text size scale                   |
| направи го синьо, смени цвета на червен | make it blue, change colour to red    | Text colour; warns when it becomes hard to read   |
| направи фона жълт                       | make the background yellow            | Background colour                                 |
| центрирай, подравни вляво               | center, align left                    | Text alignment                                    |
| удебели                                 | bold                                  | Bold letters                                      |
| отмени / повтори                        | undo / redo                           | History                                           |
| следващ, предишен, първи, последен блок | next, previous, first, last block     | Selects a block in reading order                  |
| иди на заглавието, избери снимката      | go to the heading, select the picture | Selects the next block of that kind               |
| опиши страницата                        | describe the page                     | The page in short: parts, blocks, main heading    |
| опиши подробно, прочети всичко          | describe in detail, read everything   | Every part of the page, one by one                |
| къде съм, прочети текста                | where am I, read the text             | The selected block and where it is                |
| покажи на телефон                       | show on phone                         | Changes the preview device                        |
| запази                                  | save                                  | Saves now                                         |
| публикувай → да / не                    | publish → yes / no                    | Publishes after asking                            |
| помощ                                   | help                                  | Says what can be said                             |
| спри да слушаш                          | stop listening                        | Ends hands-free listening                         |

Colours: червен, син, зелен, жълт, оранжев, лилав, розов, черен, бял, сив, кафяв, and the theme's
основния цвят, втория цвят, акцент. The named colours are dark enough for text on white.

## Browsers and voices

| System          | Speech input                                  | Bulgarian voice for answers                                                                      |
| --------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Windows, Chrome | yes (Google's speech service, needs internet) | none by default; add "Bulgarian" in Settings → Time & language → Speech, or use a screen reader  |
| Windows, Edge   | yes (Microsoft's service, needs internet)     | Microsoft "Kalina" (online voices)                                                               |
| macOS, Chrome   | yes                                           | none by default; System Settings → Accessibility → Spoken Content → System voice → Manage voices |
| Android, Chrome | yes (on-device for some languages)            | Google TTS: install the Bulgarian voice data                                                     |
| Firefox, Safari | no – typed commands only                      | –                                                                                                |

The commands themselves are understood on the device; only the browser's speech recognition
may use a server. When there is no Bulgarian voice, `speak()` says nothing and the screen reader
announcement is the answer.

## Manual check (plan: two browsers or systems at least)

For each of Windows + Chrome, Windows + Edge, macOS + Chrome and Android + Chrome:

1. Allow the microphone; tap the button and say "първи блок": the first section is selected.
2. Hold Alt+M (desktop) and say "добави снимка", "направи текста по-голям", "направи го синьо",
   "отмени", "опиши страницата", "опиши подробно".
3. Hands-free: say three commands in a row, then "спри да слушаш".
4. Say "публикувай", then "не"; again "публикувай", then "да".
5. Say something that is no command ("какво е времето") with and without internet.
6. Note the words that were misheard: they are new synonyms or tests for the parser.

Record the results (system, browser, voice used, commands that worked out of 20) in
docs/devlog.md.
