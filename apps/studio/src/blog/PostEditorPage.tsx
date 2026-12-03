import { announce } from '@ssb/a11y';
import { parseCommand, postGrammar } from '@ssb/voice';
import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { NodeSelection, Selection, TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { EditorContent, type Editor, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { ArrowLeft, AudioLines, Eye, Mic, MicOff, Send, Sparkles } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';

import {
  cleanText,
  getPost,
  listPosts,
  type Post,
  type PostInput,
  publishPost,
  unpublishPost,
} from '../api/blog';
import { PageHeading } from '../components/PageHeading';
import { useDocumentTitle } from '../components/useDocumentTitle';
import { pushAfterPublish } from '../github/githubStore';
import { useApiData } from '../manage/useApiData';
import { paths } from '../paths';
import { useProjectData } from '../projects/loaders';
import { useOnline } from '../utils/useOnline';
import { postState } from './BlogPage';
import { CategoriesField } from './CategoriesField';
import { type ChosenImage, ImageDialog, type ImageDialogControls } from './ImageDialog';
import { LinkDialog } from './LinkDialog';
import { asPostBody, type DocNode, docText, imagesWithoutAlt, wordCount } from './posts';
import { PostPreview } from './PostPreview';
import { PostToolbar, type ToolButton } from './PostToolbar';
import {
  type PostStyle,
  type PostVoiceContext,
  type PostVoiceSession,
  runPostCommand,
} from './postVoice';
import { sameWords, slugify } from './text';
import { useDictation } from './useDictation';
import { saveAnnouncement, type SaveState, usePostSaver } from './usePostSaver';
import { usePostVoice } from './usePostVoice';

/** Images in posts: the picture's description is required unless it is only decoration. */
export const PostImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      decorative: {
        default: false,
        parseHTML: (element: HTMLElement) => element.getAttribute('role') === 'presentation',
        renderHTML: (attributes: { decorative?: boolean }) =>
          attributes.decorative ? { role: 'presentation' } : {},
      },
    };
  },
}).configure({ allowBase64: true });

/** The keys of the editor, in the list under it. */
const keyRows = [
  'bold',
  'italic',
  'heading2',
  'heading3',
  'bulletList',
  'orderedList',
  'quote',
  'link',
  'undo',
  'redo',
  'save',
] as const;

/** A post's own address, as the API takes it. */
const validSlug = (slug: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);

/** "2026-11-03T10:00" in the person's time zone, for a datetime-local field. */
export function localInputValue(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

/**
 * Takes the selection as the browser has it right now. The browser says that a selection changed
 * a moment later, so a shortcut pressed right after Shift+End (quick fingers, or voice software
 * that presses the keys) would otherwise act on the selection from before.
 */
export function syncSelection(view: EditorView): void {
  const selection = view.dom.ownerDocument.getSelection();
  const { anchorNode, focusNode } = selection ?? {};
  if (!selection || !anchorNode || !focusNode) return;
  if (!view.dom.contains(anchorNode) || !view.dom.contains(focusNode)) return;
  try {
    const anchor = view.posAtDOM(anchorNode, selection.anchorOffset);
    const head = view.posAtDOM(focusNode, selection.focusOffset);
    const current = view.state.selection;
    if (current.anchor === anchor && current.head === head) return;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, anchor, head)));
  } catch {
    // A place ProseMirror cannot map (inside a picture): its own selection stays.
  }
}

/** The text a punctuation clean-up works on: the selection, else the paragraph of the cursor. */
export function cleanupRange(editor: Editor): { from: number; to: number } | null {
  const { from, to, $from } = editor.state.selection;
  if (from !== to) return { from, to };
  if (!$from.parent.isTextblock || $from.parent.content.size === 0) return null;
  return { from: $from.start(), to: $from.end() };
}

/**
 * Puts a new picture in and the cursor below it, to write on (the editor would leave the picture
 * selected, and keys pressed right after the text gets the focus back would not move away).
 */
export function insertPicture(editor: Editor, image: ChosenImage): void {
  editor.chain().insertContent({ type: 'image', attrs: image }).run();
  const { state, view } = editor;
  if (state.selection instanceof NodeSelection) {
    const below = Selection.near(state.doc.resolve(state.selection.to), 1);
    view.dispatch(state.tr.setSelection(below));
  }
}

/** Where the first picture without a description is (it must have one before publishing). */
export function firstImageWithoutAlt(editor: Editor): number | null {
  let found: number | null = null;
  editor.state.doc.descendants((node, position) => {
    if (found !== null) return false;
    const alt = typeof node.attrs.alt === 'string' ? node.attrs.alt.trim() : '';
    if (node.type.name === 'image' && node.attrs.decorative !== true && !alt) found = position;
    return true;
  });
  return found;
}

/** The picture where the cursor is (a selected image), to change its description. */
function selectedImage(editor: Editor): ChosenImage | null {
  if (!editor.isActive('image')) return null;
  const { src, alt, decorative } = editor.getAttributes('image') as Partial<ChosenImage>;
  return typeof src === 'string'
    ? { src, alt: typeof alt === 'string' ? alt : '', decorative: decorative === true }
    : null;
}

/** Formats the text where the cursor is, as the toolbar does; whether the style is now on. */
export function applyStyle(editor: Editor, style: PostStyle): 'on' | 'off' | false {
  const chain = editor.chain().focus();
  const run: Record<PostStyle, () => boolean> = {
    heading: () => chain.setHeading({ level: 2 }).run(),
    subheading: () => chain.setHeading({ level: 3 }).run(),
    paragraph: () => chain.setParagraph().run(),
    bold: () => chain.toggleBold().run(),
    italic: () => chain.toggleItalic().run(),
    bulletList: () => chain.toggleBulletList().run(),
    orderedList: () => chain.toggleOrderedList().run(),
    quote: () => chain.toggleBlockquote().run(),
  };
  if (!run[style]()) return false;
  const on =
    style === 'heading'
      ? editor.isActive('heading', { level: 2 })
      : style === 'subheading'
        ? editor.isActive('heading', { level: 3 })
        : style === 'quote'
          ? editor.isActive('blockquote')
          : editor.isActive(style);
  return on ? 'on' : 'off';
}

/**
 * What a new link is made on, taken when its dialog opens: the selected words (a selected
 * picture is not words), the link where the cursor is, and where the cursor is.
 */
export function linkPlace(editor: Editor): {
  range: { from: number; to: number } | null;
  href: string | null;
  at: number;
} {
  const { selection } = editor.state;
  const words = selection instanceof TextSelection && !selection.empty;
  return {
    range: words ? { from: selection.from, to: selection.to } : null,
    href: editor.isActive('link') ? String(editor.getAttributes('link').href) : null,
    at: selection.from,
  };
}

type Dialog =
  | ({ kind: 'link' } & ReturnType<typeof linkPlace>)
  | { kind: 'image'; existing: ChosenImage | null; reason: 'publish' | null }
  | { kind: 'preview' };

interface PostEditorProps {
  projectId: string;
  initial: Post;
  knownCategories: readonly string[];
  /** After a conflict: shows the version saved elsewhere instead of this one. */
  onLoadOther(): void;
}

function PostEditor({ projectId, initial, knownCategories, onLoadOther }: PostEditorProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'bg';
  const online = useOnline();
  const [post, setPost] = useState(initial);
  const [title, setTitle] = useState(initial.title);
  const [categories, setCategories] = useState(initial.categories);
  const [excerpt, setExcerpt] = useState(initial.excerpt);
  const [slug, setSlug] = useState(initial.slug);
  /** Whether the address was written by hand (else it follows the title of a draft). */
  const [slugChosen, setSlugChosen] = useState(initial.slug !== slugify(initial.title));
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const [when, setWhen] = useState(() => localInputValue(new Date(Date.now() + 86_400_000)));
  const [busy, setBusy] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [body, setBody] = useState<DocNode>(initial.body as DocNode);
  /** Opens the link dialog (Ctrl+K reaches it through the editor, made before this render). */
  const openLink = useRef<() => void>(() => undefined);
  /** After a dialog that changed the text, the cursor goes back into it. */
  const focusText = useRef(false);
  const announcedState = useRef<SaveState>('saved');
  const publishRef = useRef<HTMLButtonElement>(null);
  const scheduleRef = useRef<HTMLButtonElement>(null);
  const imageControls = useRef<ImageDialogControls | null>(null);
  const voiceSession = useRef<PostVoiceSession>({ pending: null });
  const bodyId = useId();
  const helpId = useId();
  const titleId = useId();
  const excerptId = useId();
  const excerptCountId = useId();
  const slugId = useId();
  const slugHelpId = useId();
  const whenId = useId();
  const sideHeadingId = useId();

  // The editor's options stay the same object from render to render: TipTap applies changed
  // options to the editor at once, and that would put back an older selection while the keys of
  // a new one (Shift+End) are still on their way – a save answered at that moment lost it.
  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        code: false,
        codeBlock: false,
        strike: false,
        horizontalRule: false,
        underline: false,
        link: {
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          HTMLAttributes: { rel: 'noopener noreferrer', target: null },
        },
      }),
      PostImage,
      Placeholder.configure({ placeholder: t('blog.editor.placeholder') }),
    ],
    [t],
  );
  const editorProps = useMemo(
    () => ({
      attributes: {
        id: bodyId,
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': t('blog.editor.body'),
        'aria-describedby': helpId,
        class: 'post-editor__body',
      },
      handleKeyDown: (view: EditorView, event: KeyboardEvent) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault();
          syncSelection(view);
          openLink.current();
          return true;
        }
        return false;
      },
    }),
    [bodyId, helpId, t],
  );
  /** What a change of the text does, as of the last render. */
  const onChange = useRef<(changed: Editor) => void>(() => undefined);
  const editor = useEditor({
    extensions,
    content: initial.body,
    editorProps,
    onUpdate: ({ editor: changed }) => onChange.current(changed),
  });

  // The address follows the title until it is written by hand; once the post has been online it
  // stays, so links to it keep working.
  const addressSlug =
    slugChosen && validSlug(slug) ? slug : post.publishedAt !== null ? post.slug : slugify(title);

  const input = (): PostInput => ({
    title: title.trim() || t('blog.newTitle'),
    slug: addressSlug,
    body: editor ? asPostBody(editor.getJSON() as DocNode) : initial.body,
    excerpt: excerpt.trim(),
    categories,
  });
  const saver = usePostSaver(projectId, initial, input, (saved) =>
    setPost((current) => ({ ...current, ...saved })),
  );
  useLayoutEffect(() => {
    onChange.current = (changed) => {
      setBody(changed.getJSON() as DocNode);
      saver.changed();
    };
  });
  const dictation = useDictation(editor, language);

  // Ctrl+S anywhere on the page saves at once.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saver.save().then((ok) => announce(t(ok ? 'blog.save.saved' : 'blog.save.notSaved')));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saver, t]);

  // Leaving with changes that are not saved: the browser asks first.
  useEffect(() => {
    if (saver.state === 'saved') return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saver.state]);

  // Screen readers hear when saving runs into a problem and when it works again (compared with
  // the last settled state, saved or a problem: saving and unsaved pass by on the way).
  useEffect(() => {
    if (saver.state === 'saving' || saver.state === 'unsaved') return;
    const message = saveAnnouncement(saver.state, announcedState.current);
    announcedState.current = saver.state;
    if (message) announce(t(message.key), { politeness: message.politeness });
  }, [saver.state, t]);

  // A dialog that changed the text gives the cursor back to it (the dialog's own clean-up
  // returns focus to where it was opened from first).
  useEffect(() => {
    if (dialog !== null || !focusText.current) return;
    focusText.current = false;
    if (!editor || editor.isDestroyed) return;
    // At once, not a frame later as `commands.focus()` does: a frame later it would put back the
    // cursor where it was, over a selection keys made meanwhile (Ctrl+Home, Shift+End).
    editor.view.focus();
    editor.view.dispatch(editor.state.tr.scrollIntoView());
  }, [dialog, editor]);

  const closeDialog = (backToText: boolean) => {
    focusText.current = backToText;
    setDialog(null);
  };

  const missingAlt = imagesWithoutAlt(body);
  const words = useMemo(() => wordCount(body), [body]);

  /** Publishes now (`at` null) or at a time; returns what to say about it. */
  const publish = async (at: string | null): Promise<string> => {
    if (missingAlt > 0) {
      // The first picture without a description opens, to be described right away.
      const position = editor && firstImageWithoutAlt(editor);
      if (editor && position !== null) {
        editor.commands.setNodeSelection(position);
        setDialog({ kind: 'image', existing: selectedImage(editor), reason: 'publish' });
      }
      return t('blog.publish.missingAlt', { count: missingAlt });
    }
    setBusy(true);
    try {
      if (!(await saver.save())) return t('blog.publish.saveFirst');
      const next = await publishPost(projectId, post.id, at);
      void pushAfterPublish(projectId);
      saver.based(next);
      setPost(next);
      if (scheduling) {
        setScheduling(false);
        scheduleRef.current?.focus();
      }
      return next.status === 'scheduled'
        ? t('blog.publish.scheduled', { state: postState(next, t, i18n.language) })
        : t('blog.publish.published', { title: next.title });
    } catch {
      return t('blog.publish.failed');
    } finally {
      setBusy(false);
    }
  };

  const unpublish = async () => {
    setBusy(true);
    try {
      const next = await unpublishPost(projectId, post.id);
      void pushAfterPublish(projectId);
      saver.based(next);
      setPost(next);
      // Its button goes away with the published state; "Публикувай сега" takes the focus.
      publishRef.current?.focus();
      announce(t('blog.publish.unpublished'));
    } catch {
      announce(t('blog.publish.failed'));
    } finally {
      setBusy(false);
    }
  };

  const cleanUp = async () => {
    if (!editor) return;
    const range = cleanupRange(editor);
    if (!range) return announce(t('blog.cleanup.nothing'));
    const { state } = editor;
    const marked = ['bold', 'italic', 'link'].some((name) =>
      state.doc.rangeHasMark(range.from, range.to, state.schema.marks[name]!),
    );
    if (marked) return announce(t('blog.cleanup.formatted'));
    const original = state.doc.textBetween(range.from, range.to, ' ', ' ');
    setCleaning(true);
    try {
      const cleaned = await cleanText(projectId, original, language);
      if (!sameWords(original, cleaned)) {
        announce(t('blog.cleanup.changedWords'));
        return;
      }
      editor.chain().focus().insertContentAt(range, { type: 'text', text: cleaned }).run();
      announce(t('blog.cleanup.done'));
    } catch {
      announce(t('blog.cleanup.failed'));
    } finally {
      setCleaning(false);
    }
  };

  const openLinkDialog = () => {
    if (editor) setDialog({ kind: 'link', ...linkPlace(editor) });
  };
  useEffect(() => {
    openLink.current = openLinkDialog;
  });

  const insertedText = (image: ChosenImage, described: boolean) =>
    image.decorative
      ? t('blog.image.insertedDecorative')
      : t(described ? 'blog.image.described' : 'blog.image.inserted', { alt: image.alt });

  const openImage = () => {
    if (editor) setDialog({ kind: 'image', existing: selectedImage(editor), reason: null });
  };

  const voiceContext = (): PostVoiceContext => ({
    t,
    title: () => title.trim() || t('blog.newTitle'),
    dialog: () => dialog?.kind ?? null,
    closeDialog: () => closeDialog(false),
    dictate: dictation.start,
    format: (style) => (editor ? applyStyle(editor, style) : false),
    history: (direction) =>
      editor
        ? direction === 'undo'
          ? editor.chain().focus().undo().run()
          : editor.chain().focus().redo().run()
        : false,
    openPicture: openImage,
    suggestDescription: () => imageControls.current?.suggest() ?? Promise.resolve(''),
    insertPicture: () => {
      const result = imageControls.current?.insert();
      if (!result) return '';
      return 'problem' in result
        ? result.problem
        : insertedText(result.inserted, dialog?.kind === 'image' && dialog.existing !== null);
    },
    preview: () => setDialog({ kind: 'preview' }),
    save: () => saver.save(),
    missingDescriptions: () => missingAlt,
    publish: () => publish(null),
  });

  const voice = usePostVoice(
    language,
    async (alternatives) => {
      const parsed = parseCommand(alternatives, { language, grammar: postGrammar });
      const heard = parsed?.heard ?? alternatives[0] ?? '';
      const reply = await runPostCommand(parsed, heard, voiceSession.current, voiceContext());
      return { ...reply, heard };
    },
    () => {
      if (dictation.listening) dictation.stop();
    },
  );

  const extra: ToolButton[] = [
    ...(voice.supported
      ? [
          {
            id: 'voice',
            icon: AudioLines,
            label: t(voice.listening ? 'blog.tools.voiceListening' : 'blog.tools.voice'),
            keys: 'Alt+M',
            pressed: voice.listening,
            onClick: voice.listening ? voice.stop : voice.listen,
          },
        ]
      : []),
    ...(dictation.supported
      ? [
          {
            id: 'dictate',
            icon: dictation.listening ? MicOff : Mic,
            label: t(dictation.listening ? 'blog.tools.dictateStop' : 'blog.tools.dictate'),
            pressed: dictation.listening,
            onClick: dictation.listening ? dictation.stop : dictation.start,
          },
        ]
      : []),
    {
      id: 'cleanup',
      icon: Sparkles,
      disabled: cleaning || !online,
      onClick: () => void cleanUp(),
    },
  ];

  const context = `${title}\n${docText(body).slice(0, 500)}`;

  return (
    <div className="post-editor">
      <div className="post-editor__main">
        <div className="field">
          <label htmlFor={titleId} className="field__label">
            {t('blog.editor.title')}
          </label>
          <input
            id={titleId}
            className="field__input post-editor__title"
            value={title}
            maxLength={200}
            onChange={(event) => {
              setTitle(event.target.value);
              saver.changed();
            }}
          />
        </div>
        {editor && (
          <PostToolbar
            editor={editor}
            controls={bodyId}
            onLink={openLinkDialog}
            onImage={openImage}
            extra={extra}
          />
        )}
        {dictation.listening && (
          <p className="post-editor__dictation" role="status">
            {t('blog.dictation.listening')}
            {dictation.interim && (
              <span className="post-editor__interim" aria-hidden="true">
                {' '}
                {dictation.interim}
              </span>
            )}
          </p>
        )}
        {dictation.problem && !dictation.listening && (
          <p className="field__error" role="alert">
            {t(`blog.dictation.problems.${dictation.problem}`)}
          </p>
        )}
        {(voice.listening || voice.reply || voice.problem) && (
          <p className="post-editor__voice">
            {voice.listening
              ? t('blog.voice.listening')
              : voice.problem
                ? t(`editor.voice.errors.${voice.problem}`)
                : t('blog.voice.heard', { heard: voice.heard ?? '', reply: voice.reply ?? '' })}
          </p>
        )}
        <EditorContent editor={editor} className="post-editor__content" />
        <p id={helpId} className="post-editor__help">
          {t('blog.editor.help', { count: words })}
        </p>
        <details className="post-editor__keys">
          <summary>{t('blog.keys.title')}</summary>
          <dl>
            {keyRows.map((key) => (
              <div key={key} className="post-editor__key">
                <dt>{t(`blog.keys.${key}.key`)}</dt>
                <dd>{t(`blog.keys.${key}.does`)}</dd>
              </div>
            ))}
          </dl>
        </details>
        {voice.supported && (
          <details className="post-editor__keys">
            <summary>{t('blog.voice.title')}</summary>
            <p className="post-editor__help">{t('blog.voice.help')}</p>
            <p className="post-editor__help">{t('blog.voice.helpDictation')}</p>
          </details>
        )}
      </div>

      <aside className="post-side" aria-labelledby={sideHeadingId}>
        <section className="post-side__group">
          <h2 id={sideHeadingId} className="post-side__title">
            {t('blog.publish.title')}
          </h2>
          <p className={`post-state post-state--${post.status}`}>
            {postState(post, t, i18n.language)}
          </p>
          <p className="post-side__save" data-state={saver.state}>
            {t(`blog.save.${saver.state}`)}
          </p>
          {saver.state === 'conflict' && (
            <div className="post-side__conflict">
              <p>{t('blog.save.conflictText')}</p>
              <button type="button" className="button" onClick={() => void saver.keepMine()}>
                {t('blog.save.keepMine')}
              </button>
              <button type="button" className="button" onClick={onLoadOther}>
                {t('blog.save.loadTheirs')}
              </button>
            </div>
          )}
          {missingAlt > 0 && (
            <p className="post-side__warning">
              {t('blog.publish.missingAlt', { count: missingAlt })}
            </p>
          )}
          <div className="post-side__actions">
            <button
              ref={publishRef}
              type="button"
              className="button button--primary"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) void publish(null).then((message) => announce(message));
              }}
            >
              <Send className="icon" aria-hidden="true" />
              {t(post.status === 'published' ? 'blog.publish.again' : 'blog.publish.now')}
            </button>
            <button
              ref={scheduleRef}
              type="button"
              className="button"
              aria-expanded={scheduling}
              onClick={() => setScheduling((open) => !open)}
            >
              {t('blog.publish.schedule')}
            </button>
            {post.status !== 'draft' && (
              <button
                type="button"
                className="button"
                aria-disabled={busy || undefined}
                onClick={() => {
                  if (!busy) void unpublish();
                }}
              >
                {t(
                  post.status === 'scheduled'
                    ? 'blog.publish.cancelSchedule'
                    : 'blog.publish.toDraft',
                )}
              </button>
            )}
            <button type="button" className="button" onClick={() => setDialog({ kind: 'preview' })}>
              <Eye className="icon" aria-hidden="true" />
              {t('blog.preview.open')}
            </button>
          </div>
          {scheduling && (
            <form
              className="post-side__schedule"
              onSubmit={(event) => {
                event.preventDefault();
                const at = new Date(when);
                if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) {
                  announce(t('blog.publish.pastDate'));
                  return;
                }
                if (!busy) void publish(at.toISOString()).then((message) => announce(message));
              }}
            >
              <label htmlFor={whenId} className="field__label">
                {t('blog.publish.when')}
              </label>
              <input
                id={whenId}
                type="datetime-local"
                className="field__input"
                value={when}
                min={localInputValue(new Date())}
                onChange={(event) => setWhen(event.target.value)}
              />
              <button type="submit" className="button button--primary">
                {t('blog.publish.scheduleConfirm')}
              </button>
            </form>
          )}
        </section>

        <CategoriesField
          value={categories}
          known={knownCategories}
          onChange={(next) => {
            setCategories(next);
            saver.changed();
          }}
        />

        <section className="post-side__group">
          <div className="field">
            <label htmlFor={excerptId} className="field__label">
              {t('blog.excerpt.label')}
            </label>
            <textarea
              id={excerptId}
              className="field__input"
              rows={3}
              maxLength={300}
              value={excerpt}
              aria-describedby={excerptCountId}
              onChange={(event) => {
                setExcerpt(event.target.value);
                saver.changed();
              }}
            />
            <p id={excerptCountId} className="field__hint">
              {t('blog.excerpt.count', { count: excerpt.length })}
            </p>
          </div>
          <details className="post-side__more">
            <summary>{t('blog.address.more')}</summary>
            <div className="field">
              <label htmlFor={slugId} className="field__label">
                {t('blog.address.label')}
              </label>
              <input
                id={slugId}
                className="field__input"
                value={slugChosen ? slug : addressSlug}
                maxLength={80}
                aria-describedby={slugHelpId}
                onChange={(event) => {
                  setSlug(
                    event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]/g, '-')
                      .replace(/-{2,}/g, '-'),
                  );
                  setSlugChosen(true);
                  saver.changed();
                }}
              />
              <p id={slugHelpId} className="field__hint">
                {t('blog.address.help', { path: `/blog/${addressSlug}` })}
              </p>
            </div>
          </details>
        </section>
      </aside>

      {dialog?.kind === 'link' && editor && (
        <LinkDialog
          current={dialog.href}
          hasSelection={dialog.range !== null}
          onApply={(href, text) => {
            // On the words or the link of when the dialog opened, whatever the cursor did since.
            const chain = editor
              .chain()
              .setTextSelection(dialog.range ?? dialog.at)
              .extendMarkRange('link');
            if (text) {
              chain
                .insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
                .run();
            } else {
              chain.setLink({ href }).run();
            }
            closeDialog(true);
            announce(t('blog.link.done'));
          }}
          onRemove={() => {
            editor
              .chain()
              .setTextSelection(dialog.range ?? dialog.at)
              .extendMarkRange('link')
              .unsetLink()
              .run();
            closeDialog(true);
            announce(t('blog.link.removed'));
          }}
          onClose={() => closeDialog(false)}
        />
      )}
      {dialog?.kind === 'image' && editor && (
        <ImageDialog
          projectId={projectId}
          context={context}
          existing={dialog.existing}
          reason={dialog.reason}
          controls={imageControls}
          onInsert={(image) => {
            if (dialog.existing) {
              editor.chain().updateAttributes('image', image).run();
            } else {
              insertPicture(editor, image);
            }
            closeDialog(true);
            announce(insertedText(image, dialog.existing !== null));
          }}
          onClose={() => closeDialog(false)}
        />
      )}
      {dialog?.kind === 'preview' && editor && (
        <PostPreview
          title={title}
          html={editor.getHTML()}
          date={post.publishedAt ?? post.publishAt}
          categories={categories}
          onClose={() => closeDialog(false)}
        />
      )}
    </div>
  );
}

/**
 * Writing a post (A25): the title, the text in a rich-text editor (TipTap) with a formatting
 * toolbar, dictation and a punctuation clean-up, pictures with a required description, and on
 * the side its state, publishing now or at a time, categories, a short description and its
 * address. Saved by itself; every change is said in words.
 */
export function PostEditorPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const { postId = '' } = useParams();
  const post = useApiData(`post:${project.id}:${postId}`, () => getPost(project.id, postId));
  const others = useApiData(`posts:${project.id}`, () => listPosts(project.id));
  useDocumentTitle(
    t('blog.editor.documentTitle', { title: post.data?.title ?? t('blog.editor.heading') }),
  );
  const known = useMemo(
    () => [...new Set((others.data ?? []).flatMap((item) => item.categories))].sort(),
    [others.data],
  );

  return (
    <div className="post-page">
      <p className="post-page__back">
        <Link to={paths.blog(project.id)}>
          <ArrowLeft className="icon" aria-hidden="true" />
          {t('blog.editor.back')}
        </Link>
      </p>
      <PageHeading>{t('blog.editor.heading')}</PageHeading>
      {post.status === 'loading' && <p role="status">{t('common.loading')}</p>}
      {post.status === 'failed' && (
        <p className="manage-error" role="alert">
          {t('blog.problems.loadPost')}
        </p>
      )}
      {post.status === 'ready' && (
        // A newer version (loaded after a conflict) starts the editor again with it.
        <PostEditor
          key={`${post.data.id}:${post.data.version}`}
          projectId={project.id}
          initial={post.data}
          knownCategories={known}
          onLoadOther={() => {
            getPost(project.id, postId).then(
              (latest) => {
                post.set(latest);
                announce(t('blog.save.loadedOther'));
              },
              () => announce(t('blog.save.loadOtherFailed')),
            );
          }}
        />
      )}
    </div>
  );
}
