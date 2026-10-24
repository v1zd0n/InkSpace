import type { PostBody } from '../api/blog';

/**
 * The text of a post is a ProseMirror document (what TipTap writes, `PostBody` of the API):
 * `{ type: 'doc', content: [...] }`. These helpers read it without the editor, for the post
 * list, the mock API and the checks before publishing.
 */

export interface DocNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export const emptyDoc = (): DocNode => ({ type: 'doc', content: [{ type: 'paragraph' }] });

/** A document of the editor as the API takes it: `{ type: 'doc', content }`. */
export function asPostBody(doc: DocNode): PostBody {
  if (doc.type !== 'doc') throw new Error(`A post is a document, not a ${doc.type}`);
  return { type: 'doc', content: (doc.content ?? []).map((node) => ({ ...node })) };
}

/** Every node of a document, in reading order. */
export function nodesOf(node: DocNode): DocNode[] {
  return [node, ...(node.content ?? []).flatMap(nodesOf)];
}

/** The text of a document on one line: blocks separated by spaces. */
export function docText(doc: DocNode): string {
  const blocks: string[] = [];
  const visit = (node: DocNode) => {
    if (node.type === 'text') {
      blocks[blocks.length - 1] += node.text ?? '';
      return;
    }
    if (node.type === 'hardBreak') {
      blocks[blocks.length - 1] += ' ';
      return;
    }
    const textBlock = node.type === 'paragraph' || node.type === 'heading';
    if (textBlock) blocks.push('');
    for (const child of node.content ?? []) visit(child);
  };
  visit(doc);
  return blocks
    .map((block) => block.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' ');
}

/** A sentence or two for the post list and for sharing: the start of the text. */
export function excerptOf(doc: DocNode, maxLength = 160): string {
  const text = docText(doc);
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > maxLength / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:–-]+$/, '')}…`;
}

/** Images that show something but have no description: a post cannot go online with them. */
export function imagesWithoutAlt(doc: DocNode): number {
  return nodesOf(doc).filter(
    (node) =>
      node.type === 'image' &&
      node.attrs?.decorative !== true &&
      !(typeof node.attrs?.alt === 'string' && node.attrs.alt.trim()),
  ).length;
}

/** How many words a post has. */
export function wordCount(doc: DocNode): number {
  return docText(doc).split(/\s+/).filter(Boolean).length;
}
