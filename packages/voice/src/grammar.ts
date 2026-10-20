import type { VoiceLanguage } from './text.js';
import type { SlotName } from './vocabulary.js';

/** Every voice command the studio understands (A20). */
export const commandIds = [
  'add',
  'delete',
  'moveUp',
  'moveDown',
  'bigger',
  'smaller',
  'colour',
  'background',
  'align',
  'bold',
  'undo',
  'redo',
  'next',
  'previous',
  'first',
  'last',
  'select',
  'describePage',
  'describeDetailed',
  'describeSelected',
  'device',
  'save',
  'publish',
  'confirm',
  'cancel',
  'help',
  'stopListening',
] as const;
export type CommandId = (typeof commandIds)[number];

/** The values a phrase fills in by itself, e.g. "центрирай" means align = center. */
export type FixedSlots = Partial<Record<SlotName, string>>;

/**
 * One way to say a command. Words are separated by spaces; `a|b` are alternatives for one word,
 * `по_голям` is two words that count as one alternative, a trailing `?` makes a word optional and
 * `{block}` is a slot filled from the vocabulary.
 */
export type Phrase = string | { say: string; slots: FixedSlots };

/** The phrases of a set of commands, in both languages. */
export type CommandGrammar<Command extends string> = Readonly<
  Record<Command, Readonly<Record<VoiceLanguage, readonly Phrase[]>>>
>;

/** The editor's commands. */
export type Grammar = CommandGrammar<CommandId>;

export const grammar: Grammar = {
  add: {
    bg: ['добави|сложи|вмъкни|постави|създай|направи {block}'],
    en: ['add|insert|put|create|make {block}'],
  },
  delete: {
    bg: ['изтрий|махни|премахни|изхвърли {block}?'],
    en: ['delete|remove|erase {block}?'],
  },
  moveUp: {
    bg: ['премести|мести|вдигни|качи нагоре|горе', 'нагоре'],
    en: ['move|shift up', 'up'],
  },
  moveDown: {
    bg: ['премести|мести|свали|смъкни надолу|долу', 'надолу'],
    en: ['move|shift down', 'down'],
  },
  bigger: {
    bg: [
      'направи? текста|шрифта|буквите|размера? по_голям|по_големи|по_голяма|по_голямо|по_едър|по_едри',
      'по_голям|по_големи|по_едър|по_едри текст|шрифт|букви?',
      'увеличи|уголеми текста|шрифта|буквите|размера?',
    ],
    en: [
      'make? text|font|letters|size? bigger|larger',
      'bigger|larger text|font|letters?',
      'increase|enlarge text|font|size?',
    ],
  },
  smaller: {
    bg: [
      'направи? текста|шрифта|буквите|размера? по_малък|по_малки|по_малка|по_малко|по_дребен|по_дребни',
      'по_малък|по_малки|по_дребен|по_дребни текст|шрифт|букви?',
      'намали|смали текста|шрифта|буквите|размера?',
    ],
    en: [
      'make? text|font|letters|size? smaller',
      'smaller text|font|letters?',
      'decrease|reduce|shrink text|font|size?',
    ],
  },
  colour: {
    bg: [
      'смени|промени|сложи? цвета|цвят на? текста? в|на? {colour}',
      'направи|оцвети|боядисай в? {colour}',
    ],
    en: [
      'change|set|make? colour|color of? text? to? {colour}',
      'make|paint|colour|color|turn {colour}',
    ],
  },
  background: {
    bg: ['направи|смени|промени|оцвети|сложи? фона|фон на|в? {colour}'],
    en: ['make|change|set|paint? background to? {colour}'],
  },
  align: {
    bg: [
      'подравни|подреди|сложи {align}',
      { say: 'центрирай|центрирано', slots: { align: 'center' } },
    ],
    en: ['align {align}', { say: 'center|centre', slots: { align: 'center' } }],
  },
  bold: {
    bg: [
      'удебели|удебелен|удебелени|удебелено|по_дебел|по_дебели',
      'направи удебелен|удебелени|удебелено',
    ],
    en: ['make? bold', 'bolder'],
  },
  undo: {
    bg: ['отмени|отмяна последното?', 'върни назад'],
    en: ['undo last|that?'],
  },
  redo: {
    bg: ['повтори|възстанови'],
    en: ['redo'],
  },
  next: {
    bg: ['следващ|следващия|следващият блок|елемент?', 'напред'],
    en: ['next block|one|item?', 'forward'],
  },
  previous: {
    bg: ['предишен|предишния|предния блок|елемент?', 'назад'],
    en: ['previous block|one|item?', 'go? back'],
  },
  first: {
    bg: ['първи|първия|първият блок|елемент?'],
    en: ['first block|one|item?'],
  },
  last: {
    bg: ['последен|последния|последният блок|елемент?'],
    en: ['last block|one|item?'],
  },
  select: {
    bg: ['избери|отиди|иди|намери|покажи|към на? {block}'],
    en: ['select|choose|find|go_to {block}'],
  },
  describePage: {
    bg: ['опиши|прочети страницата|сайта', 'какво има на? страницата|сайта'],
    en: ['describe|read page|site', 'what is on page|site'],
  },
  describeDetailed: {
    bg: ['опиши|прочети страницата|сайта? подробно|изцяло', 'опиши|прочети всичко'],
    en: ['describe|read page|site? in? detail|full', 'describe|read everything'],
  },
  describeSelected: {
    bg: ['къде съм', 'какво е избрано', 'опиши|прочети избраното|блока|текста'],
    en: ['where am i', 'what is selected', 'describe|read selection|selected|block|text'],
  },
  device: {
    bg: ['покажи|виж|изглед като|на|за? {device}'],
    en: ['show|view|preview as|on? {device}'],
  },
  save: {
    bg: ['запази|запиши всичко?'],
    en: ['save all?'],
  },
  publish: {
    bg: ['публикувай|пусни|качи сайта|страницата?'],
    en: ['publish site|page?', 'go live', 'put site? online'],
  },
  confirm: {
    bg: ['да|добре|потвърди|потвърждавам|давай|разбира_се'],
    en: ['yes|ok|okay|confirm|sure|go_ahead'],
  },
  cancel: {
    bg: ['не|отказ|откажи|недей'],
    en: ['no|cancel|nope'],
  },
  help: {
    bg: ['помощ', 'какво мога да кажа?', 'команди|командите'],
    // "can" is a filler word (dropped before matching), so it is optional here.
    en: ['help', 'what can? i say', 'commands'],
  },
  stopListening: {
    bg: ['спри да? слушаш|слушането?', 'стоп', 'край'],
    en: ['stop listening?'],
  },
};

/** Voice commands of the post editor (A25): formatting the text, pictures, saving, publishing. */
export const postCommandIds = [
  'dictate',
  'heading',
  'subheading',
  'paragraph',
  'bold',
  'italic',
  'bulletList',
  'orderedList',
  'quote',
  'picture',
  'suggestDescription',
  'preview',
  'save',
  'publish',
  'undo',
  'redo',
  'confirm',
  'cancel',
  'help',
] as const;
export type PostCommandId = (typeof postCommandIds)[number];

export const postGrammar: CommandGrammar<PostCommandId> = {
  dictate: {
    bg: [
      'диктувай|диктуване|диктовка',
      'започни|пусни диктовка|диктовката|диктуването',
      'пиши|пиша с глас|гласа',
    ],
    en: ['dictate', 'start dictation|dictating', 'type|write by|with voice'],
  },
  heading: {
    bg: ['направи|сложи? заглавие'],
    en: ['make? heading|title'],
  },
  subheading: {
    bg: ['направи|сложи? подзаглавие'],
    en: ['make? subheading|subtitle'],
  },
  paragraph: {
    bg: ['направи? обикновен|нормален|обичаен текст', 'абзац'],
    en: ['make? normal|plain text', 'paragraph'],
  },
  bold: {
    bg: ['удебели|удебелен|удебелено|получер', 'направи удебелен|удебелено|получер'],
    en: ['make? bold', 'bold text'],
  },
  italic: {
    bg: ['курсив|наклонен|наклонено|наклони', 'направи курсив|наклонен|наклонено'],
    en: ['make? italic|italics'],
  },
  bulletList: {
    bg: ['направи|сложи? списък', 'списък с точки|водачи'],
    en: ['make? list|bullets', 'bullet|bulleted list'],
  },
  orderedList: {
    bg: ['номериран списък', 'списък с номера|числа|цифри', 'номерирай'],
    en: ['numbered|ordered list', 'number list?'],
  },
  quote: {
    bg: ['направи|сложи? цитат'],
    en: ['make? quote|quotation'],
  },
  picture: {
    bg: ['добави|сложи|вмъкни|качи снимка|картинка|изображение|фотография', 'снимка|картинка'],
    en: ['add|insert|put picture|image|photo', 'picture|image|photo'],
  },
  suggestDescription: {
    bg: ['предложи|подскажи описание', 'опиши снимката|картинката'],
    en: ['suggest|propose description', 'describe picture|image|photo'],
  },
  preview: {
    bg: ['преглед', 'покажи|виж прегледа|публикацията', 'как изглежда'],
    en: ['preview', 'show preview|post', 'how does? look'],
  },
  save: grammar.save,
  publish: {
    bg: ['публикувай|пусни публикацията|поста?'],
    en: ['publish post?', 'go live'],
  },
  undo: grammar.undo,
  redo: grammar.redo,
  confirm: grammar.confirm,
  cancel: {
    bg: ['не|отказ|откажи|недей|затвори'],
    en: ['no|cancel|nope|close'],
  },
  help: grammar.help,
};
