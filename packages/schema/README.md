# @ssb/schema

The page format of Sketch Site Builder: a page is a tree of blocks, and every change is an operation that comes with its inverse, so any change can be undone. See [SPEC.md](./SPEC.md) for the rules.

```ts
import { applyOp, createBlock, createPage, validate } from '@ssb/schema';

const page = createPage({
  id: 'home',
  title: 'Начало',
  children: [createBlock('section', { id: 'hero' })],
});
```

## The operations

Every call returns the new page and the operation that undoes it. The original page is never changed.

### insert

```ts
const { page: next, inverse } = applyOp(page, {
  type: 'insert',
  parentId: 'hero',
  index: 0,
  block: createBlock('heading', { id: 'title', props: { text: 'Моята история', level: 1 } }),
});
// inverse: { type: 'remove', id: 'title' }
```

### remove

```ts
applyOp(page, { type: 'remove', id: 'title' });
// inverse: { type: 'insert', parentId: 'hero', index: 0, block: <the removed heading> }
```

### move

`index` is the position in the new parent after the move.

```ts
applyOp(page, { type: 'move', id: 'title', newParentId: 'about', index: 2 });
// inverse: { type: 'move', id: 'title', newParentId: 'hero', index: 0 }
```

### updateProps

`null` removes a prop.

```ts
applyOp(page, { type: 'updateProps', id: 'title', patch: { text: 'За мен' } });
// inverse: { type: 'updateProps', id: 'title', patch: { text: 'Моята история' } }
```

### updateStyle

Styles are set per breakpoint (`base`, `tablet`, `mobile`) and inherit from bigger to smaller screens. `null` goes back to the inherited value.

```ts
applyOp(page, {
  type: 'updateStyle',
  id: 'title',
  breakpoint: 'mobile',
  patch: { fontSize: 'xl', textAlign: 'left' },
});
// inverse: { type: 'updateStyle', id: 'title', breakpoint: 'mobile', patch: { fontSize: null, textAlign: null } }
```

### updateMeta

Editor-only information such as the name in the layers tree; visitors never see it.

```ts
applyOp(page, { type: 'updateMeta', id: 'hero', patch: { name: 'Начало на страницата' } });
// inverse: { type: 'updateMeta', id: 'hero', patch: { name: null } }
```

## Undo

Keep the inverses and apply them in reverse order. `applyOps` does it for a batch:

```ts
const { page: changed, inverses } = applyOps(page, [opA, opB, opC]);
const { page: original } = applyOps(changed, inverses); // equal to `page` again
```

## Validation

`validate(page, registry)` checks a page against the block definitions of `@ssb/blocks` (known types, valid props, allowed children, unique ids). `checkOp(page, op, registry)` tells whether one operation may be applied, before the editor dispatches it.

## JSON Schema

`pnpm --filter @ssb/schema build` writes `dist/page.schema.json`, `site.schema.json`, `operation.schema.json` and `tokens.schema.json`, generated from the Zod schemas.
