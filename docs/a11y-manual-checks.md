# Manual accessibility checks

Automated tests cover a lot (axe on every route, keyboard flows, accessibility-tree snapshots in
`apps/studio/e2e/screen-reader.spec.ts`, a touch drag). What only a person can judge is listed
here: does it make sense when you hear it? Do these before every defence and after big changes,
and write the date and what you found in docs/devlog.md.

## Setup

- Windows: NVDA (free, nvaccess.org) with Chrome or Firefox. Speech viewer on (NVDA menu → Tools →
  Speech viewer) helps to read what was said.
- Mac: VoiceOver (Cmd+F5) with Safari.
- Phone: TalkBack (Android) or VoiceOver (iPhone), for the published site and the touch drag.
- Studio language Bulgarian. NVDA must use a Bulgarian voice (eSpeak NG has one).

## Editor

1. Open a project. You should hear the page heading (the project name) and be able to jump by
   landmarks (NVDA: D) to "Блокове", "Преглед на страницата" and "Настройки".
2. Layers tree: Tab into it. Each item is read as one sentence with its level ("ниво 2") and
   whether it is open. Up/Down, Right/Left, Home/End, Enter (you hear "Избрано: …"), F2 (rename,
   you hear the new name), Delete (a dialog; Cancel has focus; Escape closes it).
3. Alt + arrows move the focused block; you hear "Преместено: … Позиция 2 от 4 в …". At the top
   you hear "Блокът вече е най-отгоре.". "Премести в…" opens a dialog whose fields are read with
   their labels; Tab stays inside the dialog.
4. Settings: every field has its label, its help and, after a wrong value, its error. The colour
   picker's choices are radio buttons; the contrast is read as a sentence. In the tablet and phone
   views you hear "Наследено от изглед „Компютър“".
5. "Добави блок": each block is a button with its name and what it is for; after adding you hear
   "Добавен: … Позиция … в …".
6. Ctrl+Z / Ctrl+Shift+Z: you hear "Отменено: …" and "Повторено: …".
7. Saving: unplug the network. You hear "Няма връзка…"; plug it back in and you hear "Връзката
   се върна. Всичко е записано.".
8. Theme: the ready-made themes are buttons that say whether they are on ("натиснат"); the list of
   colour pairs is read with ratios in words.

## Touch

- On a tablet, hold a row of the layers tree for a moment, then drag it: the drop place shows as a
  line or a box; let go and the block moves. Scrolling the tree with a finger still works.

## What to note

- Anything read twice, in the wrong order, in English, or not at all.
- Places where you did not know where focus was.
