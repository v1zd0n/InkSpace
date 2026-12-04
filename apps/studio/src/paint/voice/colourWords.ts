import { shadeHex } from './shade';

/**
 * Colours said aloud, in Bulgarian or English – also English words that speech recognition in
 * Bulgarian writes in Cyrillic ("блу", "грийн"). Bulgarian words are matched by their stem, so
 * every form counts ("червен", "червено", "червената"); English and Cyrillic-English words only
 * as whole words, so "ред" is red but "редактор" is not.
 */
interface ColourWord {
  colour: string;
  /** Beginnings of Bulgarian words. */
  stems?: readonly string[];
  /** Whole words. */
  words?: readonly string[];
}

const colours: readonly ColourWord[] = [
  { colour: '#e63946', stems: ['червен', 'червн'], words: ['red', 'ред', 'рет'] },
  {
    colour: '#f77f00',
    stems: ['оранжев', 'портокал'],
    words: ['orange', 'ориндж', 'оринч', 'оранж', 'оранджъ'],
  },
  {
    colour: '#f4c430',
    stems: ['жълт'],
    words: ['yellow', 'йелоу', 'йеллоу', 'елоу', 'йело', 'йелло', 'ело'],
  },
  { colour: '#2a9d8f', stems: ['зелен', 'зелн'], words: ['green', 'грийн', 'грин'] },
  { colour: '#1d4ed8', stems: ['син'], words: ['blue', 'блу', 'блуу'] },
  { colour: '#5fa8ff', stems: ['небесносин', 'светлосин'], words: ['sky', 'скай'] },
  { colour: '#1b2a6b', stems: ['тъмносин'], words: ['navy', 'нейви', 'неви'] },
  {
    colour: '#7b2cbf',
    stems: ['лилав', 'виолетов', 'морав'],
    words: ['purple', 'violet', 'пърпъл', 'пърпл', 'папъл', 'вайълет'],
  },
  { colour: '#ff69b4', stems: ['розов', 'розав'], words: ['pink', 'пинк'] },
  { colour: '#8d5524', stems: ['кафяв', 'кафев'], words: ['brown', 'браун', 'брау'] },
  { colour: '#2a2522', stems: ['черн', 'черен'], words: ['black', 'блек', 'блак'] },
  { colour: '#ffffff', stems: ['бял', 'бели', 'белия'], words: ['white', 'уайт', 'вайт', 'уайд'] },
  { colour: '#8a8a8a', stems: ['сив'], words: ['grey', 'gray', 'грей', 'грэй'] },
  {
    colour: '#20b2aa',
    stems: ['тюркоаз', 'тюркоазен', 'тюркоазн'],
    words: ['turquoise', 'teal', 'cyan', 'търкоаз', 'тийл', 'циан', 'сайън'],
  },
  { colour: '#d4a017', stems: ['злат'], words: ['gold', 'golden', 'голд'] },
  { colour: '#c0c0c0', stems: ['сребър', 'сребрист', 'сребърн'], words: ['silver', 'силвър'] },
  { colour: '#e8d5b0', stems: ['бежов'], words: ['beige', 'беж'] },
  { colour: '#7b1e2b', stems: ['бордо', 'бордов'], words: ['maroon', 'burgundy', 'бургунди'] },
  { colour: '#c2185b', stems: ['малинов', 'пурпур'], words: ['magenta', 'маджента', 'raspberry'] },
  { colour: '#a4c639', stems: ['лимонен', 'лимонов'], words: ['lime', 'лайм'] },
  { colour: '#708238', stems: ['маслинен', 'маслинов'], words: ['olive', 'олив'] },
  { colour: '#ff7f50', stems: ['корал'], words: ['coral'] },
  { colour: '#ffcba4', stems: ['прасков'], words: ['peach', 'пийч'] },
  { colour: '#3eb489', stems: ['мент'], words: ['mint'] },
];

/** Words before a colour that make it lighter or darker ("светло зелено", "dark blue"). */
const lighter = ['светло', 'светъл', 'светла', 'светли', 'light', 'лайт'];
const darker = ['тъмно', 'тъмен', 'тъмна', 'тъмни', 'dark', 'дарк'];

/** A word of a stem that is no colour ("синтез", "сивата" is a colour, "белег" is not). */
const notColours = /^(?:синтез|синхрон|синдр|синоним|синтакс|белег|белот|черноморск|ментор|ментал)/;

/** The words of a phrase: small letters, no punctuation. */
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\s-]/gu, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);

/** The colour one word names, or null; "светлозелено" and "тъмночервено" count too. */
export function colourOfWord(word: string): string | null {
  const said = word.toLowerCase();
  if (notColours.test(said)) return null;
  const named = (text: string) =>
    colours.find(
      ({ stems = [], words = [] }) =>
        words.includes(text) || stems.some((stem) => text.startsWith(stem)),
    )?.colour ?? null;
  const whole = named(said);
  if (whole) return whole;
  // One word with its shade in front: "светлосиньо" is named itself, "светлозелено" is not.
  for (const [prefixes, step] of [
    [['светло', 'светл'], 1],
    [['тъмно', 'тъмн'], -1],
  ] as const) {
    const prefix = prefixes.find(
      (start) => said.startsWith(start) && said.length > start.length + 2,
    );
    const rest = prefix ? named(said.slice(prefix.length)) : null;
    if (rest) return shadeHex(rest, step);
  }
  return null;
}

/**
 * The colour a phrase names, anywhere in it ("направи го в червено", "искам светло зелено",
 * "red please"); the last one said wins. A shade word right before it makes it lighter or darker.
 * Null when no colour is named.
 */
export function colourFromSpeech(text: string): string | null {
  const words = wordsOf(text);
  let found: string | null = null;
  for (let index = 0; index < words.length; index += 1) {
    const colour = colourOfWord(words[index]!);
    if (!colour) continue;
    const before = words[index - 1] ?? '';
    found = lighter.includes(before)
      ? shadeHex(colour, 1)
      : darker.includes(before)
        ? shadeHex(colour, -1)
        : colour;
  }
  return found;
}

/** The first of the recognizer's guesses that names a colour (its best guess first). */
export function colourFromGuesses(guesses: readonly string[]): string | null {
  for (const guess of guesses) {
    const colour = colourFromSpeech(guess);
    if (colour) return colour;
  }
  return null;
}
