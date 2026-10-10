import { type BlockRegistryLike, styleDeclSchema } from '@ssb/schema';

import type { AnyBlockDefinition, BlockCategory } from './defineBlock.js';

export interface BlockRegistry extends BlockRegistryLike {
  get(type: string): AnyBlockDefinition | undefined;
  /** Every definition, in a stable order. */
  all(): readonly AnyBlockDefinition[];
  canContain(parentType: string, childType: string): boolean;
  /** Types that accept a block of this type as a child. */
  parentsOf(childType: string): string[];
}

const categories: readonly BlockCategory[] = ['structure', 'layout', 'content'];

function isCategory(value: string): value is BlockCategory {
  return (categories as readonly string[]).includes(value);
}

const styleProperties = new Set(Object.keys(styleDeclSchema.shape));

/**
 * Builds a registry and checks the definitions: unique types, defaults that match the props,
 * known style properties, and allowedChildren that name known types or categories ("@content").
 * Categories are resolved here, so a new content block is allowed everywhere content is, without
 * editing other blocks.
 */
export function createRegistry(definitions: readonly AnyBlockDefinition[]): BlockRegistry {
  const types = new Set<string>();
  for (const definition of definitions) {
    if (types.has(definition.type)) {
      throw new Error(`Block type "${definition.type}" is defined twice`);
    }
    types.add(definition.type);

    const defaults = definition.props.safeParse(definition.defaults);
    if (!defaults.success) {
      throw new Error(
        `Defaults of "${definition.type}" do not match its props: ${defaults.error.message}`,
      );
    }

    const seen = new Set<string>();
    for (const property of definition.styles) {
      if (!styleProperties.has(property) || seen.has(property)) {
        throw new Error(`"${definition.type}" lists unknown or repeated style "${property}"`);
      }
      seen.add(property);
    }
  }

  const resolve = (owner: string, entries: readonly string[]): string[] => {
    const resolved = entries.flatMap((entry) => {
      if (!entry.startsWith('@')) {
        if (!types.has(entry)) throw new Error(`"${owner}" allows unknown child type "${entry}"`);
        return [entry];
      }
      const category = entry.slice(1);
      if (!isCategory(category)) throw new Error(`"${owner}" uses unknown category "${entry}"`);
      return definitions
        .filter((definition) => definition.category === category)
        .map((definition) => definition.type);
    });
    return [...new Set(resolved)];
  };

  const sorted = [...definitions].sort((a, b) => a.type.localeCompare(b.type));
  const byType = new Map(
    sorted.map((definition) => [
      definition.type,
      { ...definition, allowedChildren: resolve(definition.type, definition.allowedChildren) },
    ]),
  );
  const all = [...byType.values()];

  return {
    get: (type) => byType.get(type),
    all: () => all,
    canContain: (parentType, childType) =>
      byType.get(parentType)?.allowedChildren.includes(childType) ?? false,
    parentsOf: (childType) =>
      all
        .filter((definition) => definition.allowedChildren.includes(childType))
        .map((definition) => definition.type),
  };
}
