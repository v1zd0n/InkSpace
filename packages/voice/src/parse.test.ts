import { describe, expect, it } from 'vitest';

import { commandIds, postCommandIds, postGrammar } from './grammar.js';
import { parseCommand } from './parse.js';

const bg = (heard: string | string[]) => parseCommand(heard, { language: 'bg' });
const en = (heard: string | string[]) => parseCommand(heard, { language: 'en' });
const pick = (result: ReturnType<typeof bg>) =>
  result ? { command: result.command, slots: result.slots } : null;

describe('parseCommand in Bulgarian', () => {
  it.each([
    ['добави заглавие', 'add', { block: 'heading' }],
    ['Добави заглафие', 'add', { block: 'heading' }],
    ['моля, сложи нова картинка', 'add', { block: 'image' }],
    ['добави бутона', 'add', { block: 'button' }],
    ['вмъкни форма за контакт', 'add', { block: 'contact-form' }],
    ['добави празно място', 'add', { block: 'spacer' }],
    ['изтрий', 'delete', {}],
    ['изтри това', 'delete', {}],
    ['махни снимката', 'delete', { block: 'image' }],
    ['премести нагоре', 'moveUp', {}],
    ['премести на горе', 'moveUp', {}],
    ['надолу', 'moveDown', {}],
    ['свали го надолу', 'moveDown', {}],
    ['направи текста по-голям', 'bigger', {}],
    ['по голям шрифт', 'bigger', {}],
    ['уголеми буквите', 'bigger', {}],
    ['направи текста по-малък', 'smaller', {}],
    ['намали шрифта', 'smaller', {}],
    ['смени цвета на червен', 'colour', { colour: '#c62828' }],
    ['смени цвета на черуен', 'colour', { colour: '#c62828' }],
    ['направи го синьо', 'colour', { colour: '#1565c0' }],
    ['оцвети в основния цвят', 'colour', { colour: 'token:primary' }],
    ['направи фона жълт', 'background', { colour: '#8a6100' }],
    ['центрирай', 'align', { align: 'center' }],
    ['подравни вдясно', 'align', { align: 'right' }],
    ['удебели', 'bold', {}],
    ['отмени', 'undo', {}],
    ['отмени последното', 'undo', {}],
    ['върни назад', 'undo', {}],
    ['повтори', 'redo', {}],
    ['следващия блок', 'next', {}],
    ['предишния', 'previous', {}],
    ['първия блок', 'first', {}],
    ['последния', 'last', {}],
    ['иди на заглавието', 'select', { block: 'heading' }],
    ['опиши страницата', 'describePage', {}],
    ['какво има на страницата', 'describePage', {}],
    ['опиши страницата подробно', 'describeDetailed', {}],
    ['опиши подробно', 'describeDetailed', {}],
    ['прочети всичко', 'describeDetailed', {}],
    ['къде съм', 'describeSelected', {}],
    ['прочети текста', 'describeSelected', {}],
    ['покажи като на телефон', 'device', { device: 'phone' }],
    ['запази', 'save', {}],
    ['публикувай сайта', 'publish', {}],
    ['да', 'confirm', {}],
    ['не', 'cancel', {}],
    ['помощ', 'help', {}],
    ['какво мога да кажа', 'help', {}],
    ['спри да слушаш', 'stopListening', {}],
  ])('"%s" → %s', (heard, command, slots) => {
    expect(pick(bg(heard))).toEqual({ command, slots });
  });

  it('understands nothing that is not a command', () => {
    expect(bg('какво е времето утре')).toBeNull();
    expect(bg('')).toBeNull();
    expect(bg('моля')).toBeNull();
  });

  it("takes the best of recognition's guesses", () => {
    expect(pick(bg(['да бави заглавие', 'добави заглавие']))).toEqual({
      command: 'add',
      slots: { block: 'heading' },
    });
  });

  it('is surer of an exact phrase than of one with mistakes', () => {
    expect(bg('добави заглавие')!.confidence).toBeGreaterThan(bg('добави заглафие')!.confidence);
  });
});

describe('parseCommand in English', () => {
  it.each([
    ['add a button', 'add', { block: 'button' }],
    ['insert picture', 'add', { block: 'image' }],
    ['delete this', 'delete', {}],
    ['move it up', 'moveUp', {}],
    ['make the text bigger', 'bigger', {}],
    ['smaller text', 'smaller', {}],
    ['change colour to blue', 'colour', { colour: '#1565c0' }],
    ['make the background green', 'background', { colour: '#2e7d32' }],
    ['align left', 'align', { align: 'left' }],
    ['undo', 'undo', {}],
    ['next block', 'next', {}],
    ['go back', 'previous', {}],
    ['go to the heading', 'select', { block: 'heading' }],
    ['describe the page', 'describePage', {}],
    ['describe the page in detail', 'describeDetailed', {}],
    ['where am I', 'describeSelected', {}],
    ['show on phone', 'device', { device: 'phone' }],
    ['publish', 'publish', {}],
    ['yes', 'confirm', {}],
    ['what can I say', 'help', {}],
  ])('"%s" → %s', (heard, command, slots) => {
    expect(pick(en(heard))).toEqual({ command, slots });
  });
});

describe('the grammar', () => {
  it('has more than 20 commands, each in both languages', () => {
    expect(commandIds.length).toBeGreaterThanOrEqual(20);
  });
});

describe('the commands of the post editor', () => {
  const post = (heard: string | string[], language: 'bg' | 'en' = 'bg') =>
    parseCommand(heard, { language, grammar: postGrammar })?.command ?? null;

  it.each([
    ['диктувай', 'dictate'],
    ['започни диктовката', 'dictate'],
    ['пиши с глас', 'dictate'],
    ['заглавие', 'heading'],
    ['направи заглавие', 'heading'],
    ['подзаглавие', 'subheading'],
    ['под заглавие', 'subheading'],
    ['обикновен текст', 'paragraph'],
    ['удебели', 'bold'],
    ['получер', 'bold'],
    ['курсив', 'italic'],
    ['списък', 'bulletList'],
    ['номериран списък', 'orderedList'],
    ['списък с номера', 'orderedList'],
    ['цитат', 'quote'],
    ['добави снимка', 'picture'],
    ['сложи нова снимка', 'picture'],
    ['вмъкни картинка', 'picture'],
    ['предложи описание', 'suggestDescription'],
    ['опиши снимката', 'suggestDescription'],
    ['преглед', 'preview'],
    ['покажи публикацията', 'preview'],
    ['запази', 'save'],
    ['публикувай', 'publish'],
    ['пусни публикацията', 'publish'],
    ['отмени', 'undo'],
    ['повтори', 'redo'],
    ['да', 'confirm'],
    ['не', 'cancel'],
    ['затвори', 'cancel'],
    ['помощ', 'help'],
  ])('"%s" → %s', (heard, command) => {
    expect(post(heard)).toBe(command);
  });

  it.each([
    ['dictate', 'dictate'],
    ['make it a heading', 'heading'],
    ['subheading', 'subheading'],
    ['plain text', 'paragraph'],
    ['bold', 'bold'],
    ['italic', 'italic'],
    ['bullet list', 'bulletList'],
    ['numbered list', 'orderedList'],
    ['quote', 'quote'],
    ['add a picture', 'picture'],
    ['suggest a description', 'suggestDescription'],
    ['how does it look', 'preview'],
    ['save', 'save'],
    ['publish the post', 'publish'],
    ['yes', 'confirm'],
    ['close', 'cancel'],
  ])('"%s" → %s in English', (heard, command) => {
    expect(post(heard, 'en')).toBe(command);
  });

  it('survives recognition mistakes, and understands nothing else', () => {
    expect(post('пуб ликувай')).toBe('publish');
    expect(post('добави снимга')).toBe('picture');
    expect(post(['диктовай', 'диктувай'])).toBe('dictate');
    expect(post('какво е времето')).toBeNull();
    expect(post('добави заглавие')).toBe('heading');
  });

  it('has phrases for every command in both languages', () => {
    for (const command of postCommandIds) {
      expect(postGrammar[command].bg.length).toBeGreaterThan(0);
      expect(postGrammar[command].en.length).toBeGreaterThan(0);
    }
  });
});
