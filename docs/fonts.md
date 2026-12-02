# Fonts

Fonts sites can use (`packages/blocks/src/fonts.ts`). Every font has Cyrillic letters.

| Font                       | Kind                                  | Licence                   | Source                           |
| -------------------------- | ------------------------------------- | ------------------------- | -------------------------------- |
| System Sans / Serif / Mono | system                                | – (already on the device) | –                                |
| Noto Sans                  | sans                                  | SIL OFL 1.1               | `@fontsource/noto-sans`          |
| PT Sans                    | sans                                  | SIL OFL 1.1               | `@fontsource/pt-sans`            |
| Montserrat                 | sans                                  | SIL OFL 1.1               | `@fontsource/montserrat`         |
| Comfortaa                  | sans (rounded)                        | SIL OFL 1.1               | `@fontsource/comfortaa`          |
| PT Serif                   | serif                                 | SIL OFL 1.1               | `@fontsource/pt-serif`           |
| Lora                       | serif                                 | SIL OFL 1.1               | `@fontsource/lora`               |
| Unbounded                  | sans (display, round)                 | SIL OFL 1.1               | `@fontsource/unbounded`          |
| Dela Gothic One            | sans (display, one weight)            | SIL OFL 1.1               | `@fontsource/dela-gothic-one`    |
| Playfair Display           | serif (display)                       | SIL OFL 1.1               | `@fontsource/playfair-display`   |
| Cormorant Garamond         | serif (display)                       | SIL OFL 1.1               | `@fontsource/cormorant-garamond` |
| Prata                      | serif (display, one weight)           | SIL OFL 1.1               | `@fontsource/prata`              |
| Yeseva One                 | serif (display, one weight)           | SIL OFL 1.1               | `@fontsource/yeseva-one`         |
| Alegreya                   | serif                                 | SIL OFL 1.1               | `@fontsource/alegreya`           |
| Literata                   | serif                                 | SIL OFL 1.1               | `@fontsource/literata`           |
| Rubik                      | sans                                  | SIL OFL 1.1               | `@fontsource/rubik`              |
| Onest                      | sans                                  | SIL OFL 1.1               | `@fontsource/onest`              |
| Manrope                    | sans                                  | SIL OFL 1.1               | `@fontsource/manrope`            |
| Jost                       | sans (geometric)                      | SIL OFL 1.1               | `@fontsource/jost`               |
| Tenor Sans                 | sans (one weight)                     | SIL OFL 1.1               | `@fontsource/tenor-sans`         |
| Oswald                     | sans (condensed)                      | SIL OFL 1.1               | `@fontsource/oswald`             |
| Caveat                     | handwriting (accent only)             | SIL OFL 1.1               | `@fontsource/caveat`             |
| Marck Script               | handwriting (accent only, one weight) | SIL OFL 1.1               | `@fontsource/marck-script`       |

- The files come from the Fontsource npm packages and are served with the site itself: no requests to Google or other font services, so visitors' addresses are not sent anywhere.
- Each web font has a Cyrillic and a Latin file for regular (400) and bold (700); `fontFiles()` lists them and `fontFaceCss()` writes the `@font-face` rules with `unicode-range`, so browsers download only the parts a page needs. Display faces drawn in one weight (Dela Gothic One, Prata, Yeseva One, Tenor Sans, Marck Script) come in regular only, and headings set in them stay regular (`--font-heading-weight`), so the browser never fakes a bold.
- The display faces and the text faces that carry them give sites a character of their own; the snail's design directions pair them (one for titles, one for text).
- Caveat and Marck Script are handwriting: the theme editor does not offer them for headings or text (`textFonts`). They only write the accent word of a heading ("Хлябът на _нашата улица_"); `siteFontIds()` adds one to a site only when a heading uses it, and the editor preview and the build load exactly those fonts.
- The SIL Open Font License allows using, embedding and redistributing the fonts with any software, also GPL software; the only conditions are to keep the licence with the font files and not to sell the fonts on their own. The licence text is in each package's `LICENSE` file and must be shipped with published sites that use the font (task B5, the compiler).
- With `lang="bg"` browsers use the Bulgarian letter forms where a font has them (Lora, for example).

## Fonts of the studio itself

| Font               | Used for                             | Licence     | Source                           |
| ------------------ | ------------------------------------ | ----------- | -------------------------------- |
| Manrope Variable   | interface text                       | SIL OFL 1.1 | `@fontsource-variable/manrope`   |
| Unbounded Variable | headings and the logo                | SIL OFL 1.1 | `@fontsource-variable/unbounded` |
| Caveat Variable    | handwritten notes                    | SIL OFL 1.1 | `@fontsource-variable/caveat`    |
| Inter Variable     | fallback for the interface text      | SIL OFL 1.1 | `@fontsource-variable/inter`     |
| Andika             | the "easier-to-read font" mode (A19) | SIL OFL 1.1 | `@fontsource/andika`             |

- Manrope, Unbounded, Caveat and Inter are variable fonts (one file per alphabet for every weight), imported in `apps/studio/src/main.tsx` and bundled by Vite.
- Manrope and Unbounded have Bulgarian letter forms; the studio turns them off (`font-feature-settings: 'locl' 0`) so all its text uses the same common forms.
- The whole studio is a designer's desk: titles in Unbounded (round and bold), handwritten notes in Caveat, the rest in Manrope; all three have Cyrillic and are shown with the common letter forms (`'locl' 0` is set on every element, since a `font` shorthand would switch it back). All are imported in `main.tsx`; with the easier-to-read font on, Andika replaces them.
- Andika (SIL International) is made for people learning to read: letters that are hard to mix up (b/d, I/l), open shapes, Cyrillic included. The fonts known for dyslexia (OpenDyslexic, Lexend, Atkinson Hyperlegible) have no Cyrillic. Its regular and bold files are imported in `main.tsx` with `unicode-range`, so the browser downloads them only when the mode is on.
