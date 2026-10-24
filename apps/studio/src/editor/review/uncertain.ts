import { type BlockRegistry, newBlock } from '@ssb/blocks';
import { type Block, findBlock, type Operation, type Page, walk } from '@ssb/schema';

/**
 * "Did you mean…?" (A15): blocks the sketch recognizer was unsure about are marked until a
 * person confirms them or picks another type. Below this confidence a block counts as unsure.
 */
export const uncertainBelow = 0.6;

/** Whether a block came from a sketch and the recognizer was not sure enough about it. */
export function isUncertain(block: Block): boolean {
  const confidence = block.meta?.confidence;
  return (
    block.meta?.source === 'sketch' && typeof confidence === 'number' && confidence < uncertainBelow
  );
}

/** Ids of the unsure blocks, in reading order. */
export function uncertainIds(page: Page): string[] {
  const ids: string[] = [];
  walk(page.root, (block) => {
    if (isUncertain(block)) ids.push(block.id);
  });
  return ids;
}

/** The unsure block after (or before) `currentId`, going round; the first one without a current. */
export function nextUncertain(
  ids: readonly string[],
  currentId: string | null,
  direction: 'next' | 'previous' = 'next',
): string | null {
  if (ids.length === 0) return null;
  const index = currentId ? ids.indexOf(currentId) : -1;
  if (index === -1) return direction === 'next' ? ids[0]! : ids[ids.length - 1]!;
  const step = direction === 'next' ? 1 : -1;
  return ids[(index + step + ids.length) % ids.length]!;
}

/**
 * The other types the block could be that fit where it is (its parent may hold them and they
 * may hold its children), in the recognizer's order, at most three.
 */
export function possibleTypes(page: Page, blockId: string, registry: BlockRegistry): string[] {
  const location = findBlock(page, blockId);
  if (!location?.parent) return [];
  const { block, parent } = location;
  return (block.meta?.alternatives ?? [])
    .filter((type) => type !== block.type && registry.get(type))
    .filter((type) => registry.canContain(parent.type, type))
    .filter((type) => block.children.every((child) => registry.canContain(type, child.type)))
    .slice(0, 3);
}

/** Props of the old block that the new type also has and accepts, so text people typed stays. */
function keptProps(block: Block, type: string, registry: BlockRegistry): Record<string, unknown> {
  const definition = registry.get(type);
  if (!definition) return {};
  const shape = definition.props.shape as Record<string, unknown>;
  const candidate = Object.fromEntries(Object.entries(block.props).filter(([key]) => key in shape));
  const merged = { ...definition.defaults, ...candidate };
  return definition.props.safeParse(merged).success ? candidate : {};
}

/**
 * Operations that turn the block into another type in place, as one undo step: the old block
 * is removed and a new one with the same id is inserted where it was. Props both types share
 * (like a text) and the children are kept; the block counts as confirmed by the person.
 */
export function replaceTypeOperations(
  page: Page,
  blockId: string,
  type: string,
  registry: BlockRegistry,
): Operation[] {
  const location = findBlock(page, blockId);
  if (!location?.parent) return [];
  const { block, parent, index } = location;
  const name = block.meta?.name;
  const replacement = newBlock(type, {
    id: block.id,
    props: keptProps(block, type, registry),
    children: block.children,
    meta: { source: 'sketch', ...(name && { name }) },
  });
  return [
    { type: 'remove', id: block.id },
    { type: 'insert', parentId: parent.id, index, block: replacement },
  ];
}

/** The operation that confirms an unsure block as what it is. */
export function confirmOperation(blockId: string): Operation {
  return { type: 'updateMeta', id: blockId, patch: { confidence: null, alternatives: null } };
}
