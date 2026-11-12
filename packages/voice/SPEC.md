# @ssb/voice

## Purpose

Voice control for the studio (A20), without AI for the common commands: the command grammar in
Bulgarian and English with synonyms, a parser that survives recognition mistakes, and thin
wrappers around the browser's speech input (Web Speech API) and speech output (speechSynthesis).

## Inputs

- `parseCommand(heard: string | string[], { language: 'bg' | 'en', vocabulary?, grammar? })` –
  what speech recognition heard (one text or its alternatives, most likely first). `grammar` is
  the editor's commands by default, or another set of commands (`postGrammar`, or any
  `CommandGrammar<Id>`); the result's `command` is then one of that set.
- `createListener({ language, continuous, onInterim, onPhrase, onError, onEnd, win? })` – starts
  speech input in `bg-BG` or `en-US`.
- `speak(text, { language, voiceURI?, synthesis?, createUtterance?, onEnd? })` – says a text aloud;
  `stopSpeaking(synthesis?)` stops it.

## Outputs

- `ParsedCommand { command, slots: { block?, colour?, device?, align? }, confidence, heard }` or
  `null` when nothing matches well enough (`minConfidence` 0.72).
- 27 commands (`commandIds`): add, delete, moveUp, moveDown, bigger, smaller, colour, background,
  align, bold, undo, redo, next, previous, first, last, select, describePage, describeDetailed,
  describeSelected, device, save, publish, confirm, cancel, help, stopListening.
- Slot values: block types (`heading`, `image`, …), colours (`#rrggbb` or `token:primary`),
  devices (`desktop`, `tablet`, `phone`), alignment (`left`, `center`, `right`).
- 19 commands of the post editor (A25, `postCommandIds`, `postGrammar`): dictate, heading,
  subheading, paragraph, bold, italic, bulletList, orderedList, quote, picture,
  suggestDescription, preview, save, publish, undo, redo, confirm, cancel ("затвори" too), help.
  Saving, undo, redo, "да" and help are said as in the editor.

## How the parser works

1. `normalize` lower-cases, removes punctuation and splits hyphens ("По-голям" → "по голям");
   `tokenize` splits into words; filler words ("моля", "нова", "please", "the") are dropped.
2. Each phrase of the grammar is a list of word groups (`добави|сложи {block}`): alternatives
   with `|`, two-word alternatives with `_`, optional groups with `?`, slots in braces.
3. Groups are matched in order; up to two unknown words may come before a group. A word matches
   when `wordScore` > 0: the same word (1), a Bulgarian form of it – the expected word plus at
   most three letters, like "заглавието" or "синьо" (0.95) – or a word with few mistakes, as many
   as `allowedEdits` allows by length (Levenshtein distance; none for words of up to 3 letters).
   Two heard words may also match one expected word and the other way round ("на горе").
4. The confidence is the mean score of the matched groups times how many heard words were used
   (`0.5 + 0.5 × coverage`); the best phrase over all alternatives wins, and of two that match
   as well, the one that comes first in the grammar.

## Depends on

Nothing at run time. The studio adds the block names from `@ssb/blocks` to the vocabulary.

## Rules

- No AI and no network for parsing: commands are understood on the device. (Chrome's speech
  input itself may use a server; that is the browser's.)
- Short words must match exactly ("да" never matches "не").
- Speech output returns `false` when the system has no voice for the language; the studio then
  relies on the screen reader announcement alone.
- A saved `voiceURI` selects that installed voice; if it disappears, the normal language choice is used. Completion is delivered at most once even if a browser reports both end and error.
- A long text is said in parts (`speechChunks`, up to 200 characters: whole sentences, else
  clauses, else words), because Chrome stops one utterance after about 15 seconds. `onEnd` is
  called once, after the last part, also when speaking is stopped or fails.

## Done when

- Every command has Bulgarian and English phrases and a unit test, also with misrecognized words;
  the same for the commands of the post editor.
- Recognition and synthesis are tested with stand-ins for the browser APIs.

## Out of scope

- What a command does in the editor (the studio's `src/editor/voice`) or in the post editor
  (`src/blog/postVoice.ts`).
- Recognizing speech itself (the browser does).
