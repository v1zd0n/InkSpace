import type { ParsedCommand, PostCommandId } from '@ssb/voice';
import type { TFunction } from 'i18next';

/** How the text is formatted by voice: the same as the toolbar's buttons. */
export type PostStyle =
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'bold'
  | 'italic'
  | 'bulletList'
  | 'orderedList'
  | 'quote';

const styles: ReadonlySet<string> = new Set<PostStyle>([
  'heading',
  'subheading',
  'paragraph',
  'bold',
  'italic',
  'bulletList',
  'orderedList',
  'quote',
]);

/** What the post editor says back after a voice command. */
export interface PostVoiceReply {
  text: string;
  /** False when the editor already said it (dictation says when it starts). */
  announce: boolean;
  /**
   * Whether it may be said aloud too. Never when dictation starts: the microphone would hear the
   * answer and write it into the post.
   */
  speak: boolean;
  /** What happens once listening has ended (dictation needs the microphone to itself). */
  after?: () => void;
}

/** What a conversation remembers between two phrases: a question waiting for "да" or "не". */
export interface PostVoiceSession {
  pending: 'publish' | null;
}

/** What the commands need from the post editor around them. */
export interface PostVoiceContext {
  t: TFunction;
  title(): string;
  /** The dialog that is open, if any: then only its own commands work. */
  dialog(): 'image' | 'link' | 'preview' | null;
  closeDialog(): void;
  dictate(): void;
  /** Whether the style is now on or off; false when it cannot be done where the cursor is. */
  format(style: PostStyle): 'on' | 'off' | false;
  /** False when there is nothing to undo or redo. */
  history(direction: 'undo' | 'redo'): boolean;
  openPicture(): void;
  /** In the picture dialog: a suggested description, and the words to say about it. */
  suggestDescription(): Promise<string>;
  /** In the picture dialog: puts the picture in, or says what is still missing. */
  insertPicture(): string;
  preview(): void;
  save(): Promise<boolean>;
  /** How many pictures still need a description (publishing opens the first of them). */
  missingDescriptions(): number;
  /** Publishes now and says how it went. */
  publish(): Promise<string>;
}

const say = (text: string, announce = true, speak = true): PostVoiceReply => ({
  text,
  announce,
  speak,
});

/**
 * Carries out a voice command of the post editor (A25) and returns what to say. Publishing asks
 * first ("Да публикувам ли …?") and waits for "да" or "не"; while a dialog is open, only its own
 * commands work (in the picture dialog: suggest a description, put the picture in, close).
 */
export async function runPostCommand(
  parsed: ParsedCommand<PostCommandId> | null,
  heard: string,
  session: PostVoiceSession,
  context: PostVoiceContext,
): Promise<PostVoiceReply> {
  const { t } = context;
  const pending = session.pending;
  session.pending = null;
  if (!parsed) return say(t('blog.voice.notUnderstood', { heard }));
  const { command } = parsed;

  if (pending === 'publish') {
    if (command === 'confirm') return say(await context.publish());
    if (command === 'cancel') return say(t('blog.voice.notPublished'));
  }

  const dialog = context.dialog();
  if (dialog) {
    if (command === 'cancel') {
      context.closeDialog();
      return say(t('blog.voice.closed'));
    }
    if (dialog === 'image') {
      if (command === 'suggestDescription') return say(await context.suggestDescription());
      if (command === 'picture' || command === 'confirm') return say(context.insertPicture());
      if (command === 'help') return say(t('blog.voice.helpPicture'));
    }
    return say(t('blog.voice.dialogOpen'));
  }

  if (styles.has(command)) {
    const style = command as PostStyle;
    const result = context.format(style);
    if (!result) return say(t('blog.voice.cannotStyle'));
    return say(t(result === 'on' ? `blog.voice.styled.${style}` : `blog.voice.unstyled.${style}`));
  }

  switch (command) {
    case 'dictate':
      // Dictation says itself that it started; nothing is said aloud into its microphone.
      return { ...say(t('blog.dictation.started'), false, false), after: context.dictate };
    case 'undo':
    case 'redo':
      return say(
        t(context.history(command) ? `blog.voice.${command}` : `blog.voice.nothingTo.${command}`),
      );
    case 'picture':
      context.openPicture();
      return say(t('blog.voice.pictureOpened'));
    case 'suggestDescription':
      return say(t('blog.voice.noPictureDialog'));
    case 'preview':
      context.preview();
      return say(t('blog.voice.previewOpened'));
    case 'save':
      return say(t((await context.save()) ? 'blog.save.saved' : 'blog.save.notSaved'));
    case 'publish':
      // A picture without a description opens instead; publishing waits for it.
      if (context.missingDescriptions() > 0) return say(await context.publish());
      session.pending = 'publish';
      return say(t('blog.voice.publishAsk', { title: context.title() }));
    case 'confirm':
    case 'cancel':
      return say(t('blog.voice.nothingToAnswer'));
    default:
      return say(t('blog.voice.help'));
  }
}
