/** The letters the text tool writes with: by hand, plain, bold titles or classic. */
export const fontChoices = ['hand', 'sans', 'display', 'serif'] as const;
export type FontChoice = (typeof fontChoices)[number];

/** The CSS font family of each choice (all loaded by the studio, all with Cyrillic). */
export const fontFamilies: Record<FontChoice, string> = {
  hand: "'Caveat Variable', cursive",
  sans: "'Manrope Variable', sans-serif",
  display: "'Unbounded Variable', sans-serif",
  serif: 'Georgia, serif',
};
