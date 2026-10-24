# Accessibility test protocol

How to check the studio by hand with screen readers, before every defence and every release.
The automatic tests (axe on every screen and dialog, in every accessibility mode, the
keyboard-only flow, reflow at 320 px, accessibility-tree snapshots) run in CI; this protocol
covers what only a person can judge: whether it makes sense when you hear it.

Write the results into the table at the end, the date and what you found into docs/devlog.md,
and record a video of at least one full run per screen reader (for the documentation and the
defence).

## 1. Setup

| Screen reader | Device and browser               | How to start                         | Notes                                                                                 |
| ------------- | -------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| NVDA 2025+    | Windows 10/11, Chrome or Firefox | Ctrl+Alt+N                           | Free from nvaccess.org. Voice: eSpeak NG Bulgarian. Tools → Speech viewer on.         |
| VoiceOver     | macOS, Safari                    | Cmd+F5                               | Rotor: Ctrl+Option+U. Language Bulgarian in System Settings → Accessibility → Spoken. |
| TalkBack      | Android phone, Chrome            | Volume up + down for 3 s             | For the published site, the wizard and the management tab on a phone.                 |
| VoiceOver iOS | iPhone, Safari                   | Settings → Accessibility → VoiceOver | Optional, same as TalkBack.                                                           |

- Studio language Bulgarian (the header's "Език"). The page must say `lang="bg"`, so the reader
  picks the Bulgarian voice by itself.
- Start each run logged out, with the mock data reset (in the browser: clear the site data).
- Recording: Windows Game Bar (Win+Alt+R) or OBS with the system sound; macOS Cmd+Shift+5 with
  "Options → Microphone: none" and the system sound through BlackHole or a second device.

## 2. The full flow (run it with each screen reader)

Do every step with the screen reader's own keys only; no mouse, no looking. Note what you
hear when it is wrong, missing, in English, read twice or in the wrong order.

1. **Start page** (`/`): you hear the title "Нарисувайте сайта си. Ние ще го построим." first;
   landmarks (NVDA: D) are the banner, the main content and the footer. "Достъпност" opens the
   settings dialog: focus is on the first switch, every switch is read with its name, state and
   description; Escape closes it and focus is back on the button.
2. **Registration and login**: every field is read with its label and hint; a wrong value is
   read as an error together with the field; after login you hear "Моите проекти".
3. **Wizard** (`/new`): each question is read when it appears (focus on it), "Стъпка 3 от 7"
   is read with the progress, the purpose cards are radio buttons (arrows move between them),
   an empty name says the error and keeps focus in the field. At the end you hear "Сайтът ви е
   готов".
4. **Editor**: the heading is the project name; landmarks "Лента на редактора", "Блокове",
   "Преглед на страницата" and "Настройки". In the layers tree every item is one sentence with
   its level; Enter selects ("Избрано: …"), F2 renames, Delete asks (Cancel has focus), Alt +
   arrows move ("Преместено: … Позиция 2 от 4 в …").
5. **Describe the page** (Alt+O, or "Опиши страницата" in the top bar): the dialog
   "Описание на страницата" is read together with the short description (its parts, how many
   blocks of each kind, the main heading, what to fix); focus is on "Кратко". The arrow keys
   choose "Подробно" and you hear every part ("Част 1 от 3: секция „Начало“. …"). "Прочети на
   глас" reads it with the system voice and becomes "Спри четенето"; Escape returns focus.
   With a blind participant: let them listen to the detailed description only, then ask what is
   on the page and in which order, and compare with the page (A24: "tested with a screen-reader
   user").
6. **Change a block**: in "Настройки" every field is read with its label and help; choosing a
   size, an alignment or a colour is confirmed after a moment ("„Размер на текста“ на
   „Заглавие“: Голям."); Ctrl+Z says "Отменено: …". Undo after adding a block keeps focus in
   the tree (it does not jump to the top of the page).
7. **Assistant** (tab "Асистент"): send "Добави форма за контакт". You hear the whole answer
   once (not word by word), then the proposal list ("Ще добави „Секция“ под …"). "Приеми"
   moves focus to "Отмени"; you hear "Промяната е приложена…".
8. **Publish** ("Публикувай"): a dialog "Сайтът е публикуван" opens with focus on the address;
   Escape returns focus to the button.
9. **Management → Forms**: the menu is read as "Части на управлението"; the messages table is
   read with its caption, column headers and the sender's name as the row header; "Показани: 3
   от 3." changes when you search.
10. **Accessibility statement** (`/accessibility`): headings level 2 for each part; the keys
    table is read with its caption; sending an empty report says the error and puts focus in the
    field; a sent report says "Благодарим! Съобщението е изпратено.".

## 3. Voice (Chrome or Edge with a microphone)

1. Tap the microphone in the editor's top bar and say "първи блок": the first block is selected
   and you hear "Избрано: …". Hold Alt+M and say "добави снимка", then "отмени", then
   "опиши страницата" (the short description) and "опиши подробно" (every part).
2. With NVDA on, turn off "Отговаряй с глас" in the Voice tab: you hear each answer once, from
   NVDA. With it on, the system voice says it too.
3. The full voice checklist per system is in docs/voice.md.

## 4. Display modes (look, with and without a screen reader)

| Mode                   | What to check                                                                                   |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| Large buttons and text | Every button, tab and tree row is at least 48 px high; nothing is cut off; tabs wrap.           |
| High contrast          | Black on white, borders on every control, selected items yellow with a black outline.           |
| Easier-to-read font    | Andika everywhere in the studio (not in the preview of the site); Bulgarian letters look right. |
| No motion              | No animation on the start page, the wizard or the dialogs.                                      |
| Plain language         | "Какво има на страницата", "Пусни сайта в интернет"; nothing is left untranslated.              |
| Windows high contrast  | Windows: Settings → Accessibility → Contrast themes. Selected tabs and tree rows stay visible.  |
| Zoom 200 % and 400 %   | Ctrl + plus in the browser. Nothing needs sideways scrolling except the preview and the sheet.  |

## 5. Severity

- **Blocker**: a task cannot be finished (a control cannot be reached or has no name).
- **Serious**: the task is finished only with a workaround or a guess.
- **Minor**: annoying (read twice, an English word, an unclear name), but the task works.

Fix blockers before the defence; write every finding as an issue with the steps and what was
heard.

## 6. Results

| Date | Tester | Screen reader and version | Browser and OS | Steps passed | Blockers | Serious | Minor | Video |
| ---- | ------ | ------------------------- | -------------- | ------------ | -------- | ------- | ----- | ----- |
|      |        |                           |                |              |          |         |       |       |
