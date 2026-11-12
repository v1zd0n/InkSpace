# @ssb/agent

## Purpose

The AI assistant's base (B14). The assistant never changes a page: the model calls tools that read the page and propose operations from `@ssb/schema`, each operation is checked before it joins the proposal, and the studio shows the proposal for people to accept (one undo step). The model sits behind an interface, with a fake model for tests, so nothing here needs an API key. Retrieval (RAG over pgvector) comes later.

## Inputs

- `runAssistant({ model, page, registry, messages, maxSteps = 8 })`:
  - `model: AiModel { generate({ system, messages, tools }) → { text?, toolCalls } }`.
  - `page`: the page the person is looking at (`Page` of `@ssb/schema`); it is never changed.
  - `registry`: the block registry of `@ssb/blocks`.
  - `messages: ChatMessage[]`: the conversation so far (`user`, `assistant` with `toolCalls`, `tool` with `toolCallId`).
- `fakeModel(script)`: answers the n-th request with the n-th step of the script (a turn, or a function of the request that can read earlier tool answers); records every request.

## Outputs

- The embedded `/assistant/chat` handler accepts a validated current page, version and selected block. `converse` uses Groq JSON behind `AiModel` and the existing checked tool loop to distinguish ordinary chat, page proposals and image requests. Paint being open never overrides a named website request. Only an explicit drawing task enters AI Horde; page/chat work needs no Horde key.
- Page tools also expose `update_style` (schema-limited colour, background, typography and alignment); `read_block` returns allowed styles and props schema. Every operation still passes `propose` and whole-page validation. A proposal carries the snapshot version for the studio's Accept/Undo flow.

- `AssistantResult { text, proposal: { pageId, operations } | null, stoppedEarly }`. `proposal` is null when nothing changes.
- `AssistantUnavailableError` when the model fails (the API answers `503 assistant_unavailable`).
- `pageOutline(page)`: one line per block, `[id] type h1: text`, indented by depth.
- `createTools(registry)`, `propose(workspace, op, registry)`, `systemPrompt`.

### The tools

| Tool               | Input                                 | Does                                                             |
| ------------------ | ------------------------------------- | ---------------------------------------------------------------- |
| `read_outline`     | –                                     | The outline with ids, including the changes proposed so far      |
| `read_block`       | `id`                                  | One block: type, props, style, ids of its children               |
| `list_block_types` | –                                     | The block types with their purpose and allowed children          |
| `update_props`     | `id`, `props`                         | Proposes `updateProps`                                           |
| `insert_block`     | `parentId`, `index`, `type`, `props?` | Proposes `insert` of a new block with its defaults; gives its id |
| `move_block`       | `id`, `newParentId`, `index`          | Proposes `move`                                                  |
| `remove_block`     | `id`                                  | Proposes `remove`                                                |

Each tool answers `{ ok: true, … }` or `{ ok: false, error }`; the model reads the error and can try again. Tool inputs go to the model as JSON Schema (`z.toJSONSchema`).

## Depends on

- `@ssb/schema`: `operationSchema`, `checkOp`, `applyOp`, `applyOps`, `validate`, `findBlock`, `walk`.
- `@ssb/blocks`: `registry`, `newBlock`.
- zod (MIT).

## Rules

- Every operation is checked twice before it can be proposed: its shape with `operationSchema`, then `checkOp` against the page as the earlier proposed operations have made it (the block exists, the child is allowed there, props fit the block's schema, no new rule is broken). Only then is it applied to the working copy and added.
- Operations build on each other: a block inserted by `insert_block` can be changed by the next call.
- At the end, the whole batch is applied to the original page and validated once more; if that ever fails, nothing is proposed.
- Unknown tools and inputs that do not fit get an error answer, never an exception; the loop goes on.
- At most `maxSteps` model requests per turn, so a model that keeps calling tools cannot run forever (`stoppedEarly`).
- No real model, key or network in tests.

## Done when

- With the fake model: a proposal from reading the outline and changing a heading, the page untouched; wrong operations (empty heading, unknown block, unknown type, a child where none is allowed) answered with errors and left out; insert-then-change works; move and remove; no proposal without changes; tools sent with JSON Schemas; unknown tools and bad input answered; the step limit; a failing model reported as unavailable.

## Drawing service added to A18 and A20

`src/drawing` and `src/server.ts` implement a separate real drawing assistant, started by
`pnpm dev` on loopback port 8100. Studio also mounts the same handler automatically in its own
dev/preview server, without requiring this standalone process. It supports Groq Free tier, Gemini and optional Ollama,
validated vector generation, indexed detail edits that preserve old strokes, bounded retries,
canvas vision, cancellation, request limits and AI SDK drawing streams. See
[`docs/assistant.md`](../../docs/assistant.md) for setup, limits and the opt-in live test.
The existing page-operation assistant above keeps its original contract.

### Painted image mode

`rendering: "image"` uses Groq to describe a composition and AI Horde's free image queue to
generate a bitmap. Registered keys request `shared: false`; anonymous generation is disabled
unless explicitly opted into. The handler streams queue progress, bounds decoding and waiting,
and cancels remote jobs on disconnect. Masked detail edits preserve original pixels outside
the chosen rectangle. Images are validated data URLs, never executable markup. Tests use mocked
providers and check pixel preservation, privacy settings, cancellation and failure behaviour.

New artwork defaults to only the requested subject on a transparent background. A scene is
generated only when explicitly requested. The compatible standard model pool uses native 512px
output; SDXL 1024px is an explicit configuration option. Local CPU U-2-NetP produces actual alpha,
checked before accepting the PNG.
An opaque substitute is an explicit error. Rectangle edits copy raw RGBA bytes so transparency
can be added or erased without changing pixels outside the selected region.
The 4.7 MB background model is downloaded once to the user's cache with the upstream checksum.
ONNX Runtime uses two CPU threads; optional GPU downloads are disabled. Unit tests inject masks,
so CI never downloads weights or contacts cloud services. The queue timeout is 15 minutes.
Before insertion, a conservative visual check flags clear major failures of explicit user requirements.
Minor or low-confidence differences do not reject an image. One correction shares the 15-minute
deadline. A remaining disputed image (or one whose reviewer is down) is returned as a
`data-drawing-candidate` preview requiring explicit acceptance, never as an automatic drawing.
Light plain backgrounds use edge-connected colour removal with saliency hints; enclosed pale
details and coloured body parts missed by the model stay opaque. Non-plain surrounds use a
conservative connected saliency mask, preserving source alpha and RGB of retained pixels.

Queue/result GET requests tolerate up to three transient failures without submitting a second
generation. Optional queue metrics are normalized before streaming. Groq JSON accepts a single
object wrapped in an array/code fence and retries transient failures; an unreadable review has
its own error code. SSE heartbeats keep long waits alive. Safe failure diagnostics expose only
the code, stage, duration and error class. The opt-in live browser test uses the complete chat
path and embedded service; deterministic tests inject dropped connections and malformed reviews.

## Out of scope of the page-operation assistant

- The API endpoint `POST /projects/{projectId}/assistant/chat` and its AI SDK stream (`data-proposal` part): the API wraps `runAssistant` when a real model is connected.
- Retrieval (RAG, pgvector), and site-wide operations (design tokens and settings; page styles are supported).
