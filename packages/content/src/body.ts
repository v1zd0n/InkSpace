import { z } from 'zod';

/**
 * The text of a blog post: a ProseMirror document, what the studio's TipTap editor writes
 * (`PostBody` in docs/api/openapi.yaml): `{ type: 'doc', content: [...] }`.
 */
export interface DocNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: DocNode[];
  marks?: DocMark[];
}

export interface DocMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface PostBody extends DocNode {
  type: 'doc';
}

const markSchema = z.object({
  type: z.string().min(1).max(40),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

const nodeSchema: z.ZodType<DocNode> = z.lazy(() =>
  z.object({
    type: z.string().min(1).max(40),
    text: z.string().max(100_000).optional(),
    attrs: z.record(z.string(), z.unknown()).optional(),
    content: z.array(nodeSchema).max(5000).optional(),
    marks: z.array(markSchema).max(20).optional(),
  }),
);

/**
 * Checks the shape of a post's text. Node types the site does not know are allowed (the editor
 * may add some); they are shown as their text, see `renderPostBody`.
 */
export const postBodySchema: z.ZodType<PostBody> = z.object({
  type: z.literal('doc'),
  content: z.array(nodeSchema).max(5000).optional(),
});

/** The deepest a document may nest (lists in lists in quotes…); deeper ones are refused. */
export const maxDepth = 20;

/** How deep the document nests: a doc with paragraphs of text is 3. */
export function depthOf(node: DocNode): number {
  return 1 + Math.max(0, ...(node.content ?? []).map(depthOf));
}

/** Every node of a document, in reading order. */
export function nodesOf(node: DocNode): DocNode[] {
  return [node, ...(node.content ?? []).flatMap(nodesOf)];
}

/** The text of a document on one line: blocks separated by spaces. */
export function docText(doc: DocNode): string {
  const blocks: string[] = [''];
  const visit = (node: DocNode) => {
    if (node.type === 'text') {
      blocks[blocks.length - 1] += node.text ?? '';
      return;
    }
    if (node.type === 'hardBreak') {
      blocks[blocks.length - 1] += ' ';
      return;
    }
    if (node.type === 'paragraph' || node.type === 'heading') blocks.push('');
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

/** The uploaded pictures a post shows (`/media/<name>`), so a build can copy them. */
export function mediaOf(doc: DocNode): string[] {
  const names = nodesOf(doc)
    .filter((node) => node.type === 'image' && typeof node.attrs?.src === 'string')
    .map((node) => /^\/media\/([A-Za-z0-9._-]+)$/.exec(node.attrs?.src as string)?.[1])
    .filter((name): name is string => Boolean(name));
  return [...new Set(names)];
}
