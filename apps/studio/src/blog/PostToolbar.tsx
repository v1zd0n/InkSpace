import type { Editor } from '@tiptap/react';
import { useEditorState } from '@tiptap/react';
import {
  Bold,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  type LucideIcon,
  Quote,
  Redo2,
  Undo2,
} from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** A shortcut both ways: with Control on Windows and Linux, with ⌘ (Meta) on Apple devices. */
export function shortcutsOf(keys: string): string {
  return keys.includes('Control') ? `${keys} ${keys.replace(/Control/g, 'Meta')}` : keys;
}

/** A shortcut as people read it: "Ctrl+B". */
export function readableKeys(keys: string): string {
  return keys.replace(/Control/g, 'Ctrl');
}

/** One button of the formatting toolbar. */
interface Tool {
  id: string;
  icon: LucideIcon;
  /** Shortcut for aria-keyshortcuts and the tooltip. */
  keys?: string;
  /** Whether it is on where the cursor is (a pressed toggle). */
  active?: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
}

export const tools: readonly Tool[] = [
  {
    id: 'heading2',
    icon: Heading2,
    keys: 'Control+Alt+2',
    active: (editor) => editor.isActive('heading', { level: 2 }),
    run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'heading3',
    icon: Heading3,
    keys: 'Control+Alt+3',
    active: (editor) => editor.isActive('heading', { level: 3 }),
    run: (editor) => editor.chain().focus().toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bold',
    icon: Bold,
    keys: 'Control+B',
    active: (editor) => editor.isActive('bold'),
    run: (editor) => editor.chain().focus().toggleBold().run(),
  },
  {
    id: 'italic',
    icon: Italic,
    keys: 'Control+I',
    active: (editor) => editor.isActive('italic'),
    run: (editor) => editor.chain().focus().toggleItalic().run(),
  },
  {
    id: 'bulletList',
    icon: List,
    keys: 'Control+Shift+8',
    active: (editor) => editor.isActive('bulletList'),
    run: (editor) => editor.chain().focus().toggleBulletList().run(),
  },
  {
    id: 'orderedList',
    icon: ListOrdered,
    keys: 'Control+Shift+7',
    active: (editor) => editor.isActive('orderedList'),
    run: (editor) => editor.chain().focus().toggleOrderedList().run(),
  },
  {
    id: 'quote',
    icon: Quote,
    keys: 'Control+Shift+B',
    active: (editor) => editor.isActive('blockquote'),
    run: (editor) => editor.chain().focus().toggleBlockquote().run(),
  },
];

const history: readonly Tool[] = [
  {
    id: 'undo',
    icon: Undo2,
    keys: 'Control+Z',
    run: (editor) => editor.chain().focus().undo().run(),
  },
  {
    id: 'redo',
    icon: Redo2,
    keys: 'Control+Shift+Z',
    run: (editor) => editor.chain().focus().redo().run(),
  },
];

/** A button of the toolbar as it is shown. */
export interface ToolButton {
  id: string;
  icon: LucideIcon;
  /** Its name; by default the translation `blog.tools.<id>`. */
  label?: string;
  keys?: string;
  pressed?: boolean;
  disabled?: boolean;
  /** Starts a new group (a little space before it). */
  group?: boolean;
  onClick(): void;
}

interface PostToolbarProps {
  editor: Editor;
  /** The id of the text it formats (aria-controls). */
  controls: string;
  onLink(): void;
  onImage(): void;
  /** More buttons at the end (dictation, punctuation), in the same toolbar. */
  extra?: readonly ToolButton[];
}

/**
 * The formatting toolbar of the post editor, a WAI-ARIA toolbar: one Tab stop, the arrow keys,
 * Home and End move between its buttons; toggles say whether they are on (aria-pressed) and
 * every button names its shortcut.
 */
export function PostToolbar({ editor, controls, onLink, onImage, extra = [] }: PostToolbarProps) {
  const { t } = useTranslation();
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const state = useEditorState({
    editor,
    selector: ({ editor: shown }) => ({
      active: Object.fromEntries(tools.map((tool) => [tool.id, tool.active?.(shown) ?? false])),
      link: shown.isActive('link'),
      image: shown.isActive('image'),
      canUndo: shown.can().undo(),
      canRedo: shown.can().redo(),
    }),
  });

  const all: ToolButton[] = [
    ...tools.map((tool) => ({
      id: tool.id,
      icon: tool.icon,
      keys: tool.keys,
      pressed: state.active[tool.id] ?? false,
      onClick: () => tool.run(editor),
    })),
    {
      id: 'link',
      icon: Link2,
      keys: 'Control+K',
      pressed: state.link,
      group: true,
      onClick: onLink,
    },
    {
      id: 'image',
      icon: ImagePlus,
      // On a selected picture it opens the picture's description.
      label: state.image ? t('blog.tools.imageEdit') : undefined,
      onClick: onImage,
    },
    ...history.map((tool, index) => ({
      id: tool.id,
      icon: tool.icon,
      keys: tool.keys,
      disabled: tool.id === 'undo' ? !state.canUndo : !state.canRedo,
      group: index === 0,
      onClick: () => tool.run(editor),
    })),
    ...extra.map((tool, index) => ({ ...tool, group: tool.group ?? index === 0 })),
  ];

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % all.length
        : event.key === 'ArrowLeft'
          ? (current - 1 + all.length) % all.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? all.length - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    setCurrent(next);
    toolbarRef.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
  };

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label={t('blog.tools.label')}
      aria-controls={controls}
      className="post-toolbar"
      onKeyDown={onKeyDown}
    >
      {all.map((tool, index) => {
        const name = tool.label ?? t(`blog.tools.${tool.id}` as 'blog.tools.bold');
        const Icon = tool.icon;
        return (
          <button
            key={tool.id}
            type="button"
            className={`button button--icon post-toolbar__button${tool.group ? ' post-toolbar__button--group' : ''}`}
            tabIndex={index === Math.min(current, all.length - 1) ? 0 : -1}
            aria-pressed={tool.pressed}
            aria-keyshortcuts={tool.keys && shortcutsOf(tool.keys)}
            aria-disabled={tool.disabled || undefined}
            title={
              tool.keys ? t('blog.tools.withKeys', { name, keys: readableKeys(tool.keys) }) : name
            }
            onFocus={() => setCurrent(index)}
            onClick={() => {
              if (!tool.disabled) tool.onClick();
            }}
          >
            <Icon className="icon" aria-hidden="true" />
            <span className="visually-hidden">{name}</span>
          </button>
        );
      })}
    </div>
  );
}
