# Fonts

Fonts sites can use (`packages/blocks/src/fonts.ts`). Every font has Cyrillic letters.

| Font                       | Kind           | Licence                   | Source                   |
| -------------------------- | -------------- | ------------------------- | ------------------------ |
| System Sans / Serif / Mono | system         | – (already on the device) | –                        |
| Noto Sans                  | sans           | SIL OFL 1.1               | `@fontsource/noto-sans`  |
| PT Sans                    | sans           | SIL OFL 1.1               | `@fontsource/pt-sans`    |
| Montserrat                 | sans           | SIL OFL 1.1               | `@fontsource/montserrat` |
| Comfortaa                  | sans (rounded) | SIL OFL 1.1               | `@fontsource/comfortaa`  |
| PT Serif                   | serif          | SIL OFL 1.1               | `@fontsource/pt-serif`   |
| Lora                       | serif          | SIL OFL 1.1               | `@fontsource/lora`       |

- The files come from the Fontsource npm packages and are served with the site itself: no requests to Google or other font services, so visitors' addresses are not sent anywhere.
- Each web font has a Cyrillic and a Latin file for regular (400) and bold (700); `fontFiles()` lists them and `fontFaceCss()` writes the `@font-face` rules with `unicode-range`, so browsers download only the parts a page needs.
- The SIL Open Font License allows using, embedding and redistributing the fonts with any software, also GPL software; the only conditions are to keep the licence with the font files and not to sell the fonts on their own. The licence text is in each package's `LICENSE` file and must be shipped with published sites that use the font (task B5, the compiler).
- With `lang="bg"` browsers use the Bulgarian letter forms where a font has them (Lora, for example).
