import { registry } from '@ssb/blocks';
import { type Block, type Page, checkOp, findBlock, walk } from '@ssb/schema';
import { useEditorStore } from '../editor/editorStore';
import { insertPlace } from '../editor/library/insertPlace';
import { uploadMedia } from '../api/blog';

/** Copy site-owned pictures so a reused section survives deletion of its source project. */
export async function importSectionMedia(source: Block, projectId: string): Promise<Block> {
  const encoded = JSON.stringify(source);
  const urls = [...new Set(encoded.match(/\/media\/[a-zA-Z0-9._-]+/g) ?? [])];
  const replacements = new Map<string, string>();
  for (const url of urls) {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Missing section image');
    const blob = await response.blob();
    const uploaded = await uploadMedia(
      projectId,
      new File([blob], url.split('/').at(-1)!, { type: blob.type }),
    );
    replacements.set(url, uploaded.url);
  }
  const replace = (value: unknown): unknown => {
    if (typeof value === 'string')
      return value
        .split(/(\s+|\|)/)
        .map((part) => replacements.get(part) ?? part)
        .join('');
    if (Array.isArray(value)) return value.map(replace);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, replace(entry)]));
    return value;
  };
  return replace(source) as Block;
}

/** Reusing a subtree never reuses its ids or collides with an existing anchor. */
export function reusableBlock(source: Block, page: Page): Block {
  const clone = structuredClone(source);
  const anchors = new Set<string>();
  walk(page.root, (block) => {
    if (typeof block.props.anchor === 'string') anchors.add(block.props.anchor);
  });
  const replacements = new Map<string, string>();
  walk(clone, (block) => {
    block.id = `b-${crypto.randomUUID()}`;
    if (typeof block.props.anchor === 'string') {
      const old = block.props.anchor;
      let next = old;
      let n = 2;
      while (anchors.has(next)) next = `${old.slice(0, 35).replace(/-+$/, '')}-${n++}`;
      anchors.add(next);
      block.props.anchor = next;
      replacements.set(`#${old}`, `#${next}`);
    }
  });
  walk(clone, (block) => {
    if (typeof block.props.href === 'string')
      block.props.href = replacements.get(block.props.href) ?? block.props.href;
  });
  return clone;
}
export function selectedSection(page: Page, id: string | null): Block | undefined {
  const found = id ? findBlock(page, id) : undefined;
  return found?.block.type === 'section'
    ? found.block
    : found?.ancestors.toReversed().find((block) => block.type === 'section');
}
export function insertReusable(source: Block, label: string): string {
  const state = useEditorStore.getState();
  if (!state.page) throw new Error('No page');
  const block = reusableBlock(source, state.page);
  const place = insertPlace(state.page, registry, block.type, state.selectedBlockId);
  if (!place) throw new Error('No insertion point');
  const op = { type: 'insert' as const, ...place, block };
  if (checkOp(state.page, op, registry)) throw new Error('Invalid insertion');
  state.apply([op], label);
  state.selectBlock(block.id);
  return block.id;
}
