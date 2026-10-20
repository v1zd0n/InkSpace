import { Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { afterEach, describe, expect, it } from 'vitest';

import {
  applyStyle,
  cleanupRange,
  firstImageWithoutAlt,
  insertPicture,
  linkPlace,
  localInputValue,
  PostImage,
  syncSelection,
} from './PostEditorPage';
import { previewDocument } from './PostPreview';
import { readableKeys, shortcutsOf } from './PostToolbar';
import { isStopPhrase, writeDictation } from './useDictation';
import { saveAnnouncement } from './usePostSaver';

let editor: Editor | null = null;

/** A post editor with the post's own nodes, the cursor at the end of `html`. */
function editorWith(html: string): Editor {
  editor = new Editor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] } }), PostImage],
    content: html,
  });
  editor.commands.focus('end');
  return editor;
}

afterEach(() => {
  editor?.destroy();
  editor = null;
});

describe('dictation into the text', () => {
  it('goes on the sentence with a space, and starts a new one with a capital', () => {
    const text = editorWith('<p>Здравейте</p>');
    expect(writeDictation(text, 'запетая аз съм мария точка пиша за музеи', 'bg')).toBe(
      ', аз съм мария. Пиша за музеи',
    );
    expect(text.getText()).toBe('Здравейте, аз съм мария. Пиша за музеи');

    writeDictation(text, 'точка нов абзац второ', 'bg');
    expect(text.getHTML()).toBe('<p>Здравейте, аз съм мария. Пиша за музеи.</p><p>Второ</p>');
  });

  it('keeps words dictated in front of a word apart from it', () => {
    const text = editorWith('<p>Пловдив</p>');
    text.commands.setTextSelection(1);
    writeDictation(text, 'поздрави от', 'bg');
    expect(text.getText()).toBe('Поздрави от Пловдив');
  });

  it('starts an empty post with a capital and breaks lines where asked', () => {
    const text = editorWith('<p></p>');
    writeDictation(text, 'първи ред нов ред втори', 'bg');
    expect(text.getHTML()).toBe('<p>Първи ред<br>втори</p>');
  });

  it('knows the phrases that stop it, whatever the punctuation', () => {
    expect(isStopPhrase('Спри диктовката.', 'bg')).toBe(true);
    expect(isStopPhrase('край на диктовката', 'bg')).toBe(true);
    expect(isStopPhrase('stop dictation', 'en')).toBe(true);
    expect(isStopPhrase('спри', 'bg')).toBe(false);
  });
});

describe('the post editor', () => {
  it('formats where the cursor is and says whether the style is on', () => {
    const text = editorWith('<p>Римският стадион</p>');
    expect(applyStyle(text, 'heading')).toBe('on');
    // A heading or a picture at the end gets an empty paragraph after it, to write on.
    expect(text.getHTML()).toBe('<h2>Римският стадион</h2><p></p>');
    expect(applyStyle(text, 'subheading')).toBe('on');
    expect(applyStyle(text, 'paragraph')).toBe('on');
    expect(applyStyle(text, 'quote')).toBe('on');
    expect(text.getHTML()).toBe('<blockquote><p>Римският стадион</p></blockquote><p></p>');
    expect(applyStyle(text, 'quote')).toBe('off');
    expect(applyStyle(text, 'bulletList')).toBe('on');
    expect(applyStyle(text, 'orderedList')).toBe('on');
    expect(text.getHTML()).toBe('<ol><li><p>Римският стадион</p></li></ol><p></p>');

    text.commands.selectAll();
    expect(applyStyle(text, 'bold')).toBe('on');
    expect(applyStyle(text, 'bold')).toBe('off');
    expect(applyStyle(text, 'italic')).toBe('on');
  });

  it('tidies the selection, else the paragraph of the cursor, else nothing', () => {
    const text = editorWith('<p>първи абзац</p><p>втори абзац</p>');
    expect(cleanupRange(text)).toEqual({ from: 14, to: 25 });
    text.commands.setTextSelection({ from: 2, to: 7 });
    expect(cleanupRange(text)).toEqual({ from: 2, to: 7 });

    const empty = editorWith('<p></p>');
    expect(cleanupRange(empty)).toBeNull();
  });

  it('finds the first picture that shows something but has no description', () => {
    const text = editorWith(
      '<img src="/a.jpg" alt="Стадионът"><img src="/b.jpg" alt="" role="presentation"><p>Текст</p><img src="/c.jpg">',
    );
    const position = firstImageWithoutAlt(text);
    expect(position).not.toBeNull();
    expect(text.state.doc.nodeAt(position!)?.attrs.src).toBe('/c.jpg');
    expect(text.state.doc.nodeAt(1)?.attrs).toMatchObject({ decorative: true, alt: '' });

    const described = editorWith('<img src="/a.jpg" alt="Стадионът"><p>Текст</p>');
    expect(firstImageWithoutAlt(described)).toBeNull();
  });

  it('puts a picture in with the cursor below it, at the end or between paragraphs', () => {
    const picture = { src: '/a.jpg', alt: 'Стадионът', decorative: false };
    const text = editorWith('<p>Първи</p>');
    insertPicture(text, picture);
    expect(text.getHTML()).toBe('<p>Първи</p><img src="/a.jpg" alt="Стадионът"><p></p>');
    expect(text.state.selection.toJSON()).toEqual({ type: 'text', anchor: 9, head: 9 });

    const between = editorWith('<p>Първи</p><p>Втори</p>');
    between.commands.setTextSelection(6);
    insertPicture(between, picture);
    expect(between.getHTML()).toBe('<p>Първи</p><img src="/a.jpg" alt="Стадионът"><p>Втори</p>');
    expect(between.state.selection.$from.parent.textContent).toBe('Втори');
  });

  it('takes the selection the browser has before ProseMirror has read it', () => {
    const text = editorWith('<p>Римският стадион</p>');
    document.body.append(text.view.dom);
    const words = text.view.dom.querySelector('p')!.firstChild!;
    document.getSelection()!.setBaseAndExtent(words, 0, words, 8);
    syncSelection(text.view);
    expect(text.state.selection).toMatchObject({ from: 1, to: 9 });
    text.view.dom.remove();
  });

  it('makes a link on selected words, a link already there, or at the cursor', () => {
    const text = editorWith('<p>Пишете ми на <a href="mailto:maria@primer.bg">имейл</a></p>');
    text.commands.setTextSelection({ from: 1, to: 7 });
    expect(linkPlace(text)).toEqual({ range: { from: 1, to: 7 }, href: null, at: 1 });
    text.commands.setTextSelection(16);
    expect(linkPlace(text)).toEqual({ range: null, href: 'mailto:maria@primer.bg', at: 16 });

    const picture = editorWith('<p>Текст</p><img src="/a.jpg" alt="Стадионът">');
    picture.commands.setNodeSelection(7);
    expect(linkPlace(picture)).toMatchObject({ range: null, href: null });
  });

  it('keeps a decorative picture as decoration in its HTML', () => {
    const text = editorWith('<img src="/b.jpg" alt="" role="presentation">');
    expect(text.getHTML()).toBe('<img src="/b.jpg" alt="" role="presentation"><p></p>');
  });
});

describe('small helpers of the post editor', () => {
  it('writes a time for the date and time field in the local time zone', () => {
    const value = localInputValue(new Date(2027, 2, 1, 10, 30));
    expect(value).toBe('2027-03-01T10:30');
  });

  it('names a shortcut for Windows and Apple, and as people read it', () => {
    expect(shortcutsOf('Control+B')).toBe('Control+B Meta+B');
    expect(shortcutsOf('Alt+M')).toBe('Alt+M');
    expect(readableKeys('Control+Shift+8')).toBe('Ctrl+Shift+8');
  });

  it('makes the preview a page of its own, the title and meta escaped', () => {
    const page = previewDocument({
      title: 'Стадион <b>и</b> "театър"',
      html: '<p>Текст</p>',
      date: '1 март 2027 г.',
      categories: ['Пловдив', 'A & B'],
      language: 'bg',
    });
    expect(page).toContain('<html lang="bg">');
    expect(page).toContain('<title>Стадион &lt;b&gt;и&lt;/b&gt; &quot;театър&quot;</title>');
    expect(page).toContain('<p class="meta">1 март 2027 г. · Пловдив · A &amp; B</p>');
    expect(page).toContain('<p>Текст</p></article>');
  });

  it('says a saving problem once, a conflict at once, and when saving works again', () => {
    expect(saveAnnouncement('offline', 'saved')).toEqual({
      key: 'blog.save.offline',
      politeness: 'polite',
    });
    expect(saveAnnouncement('conflict', 'saved')).toEqual({
      key: 'blog.save.conflict',
      politeness: 'assertive',
    });
    expect(saveAnnouncement('failed', 'failed')).toBeNull();
    expect(saveAnnouncement('saved', 'offline')).toEqual({
      key: 'blog.save.recovered',
      politeness: 'polite',
    });
    expect(saveAnnouncement('saved', 'saved')).toBeNull();
  });
});
