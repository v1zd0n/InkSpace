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
- Drawing: `streamDrawingTurn({ client, model, effort = 'low', turns, canvas, language, signal })` – the conversation in words (`ChatTurn`, from the studio's messages with `turnsFromMessages`), the painting (`CanvasInfo`: its size, its drawings, the selected one) and the language; `client` is the Anthropic client (or a stand-in with `beta.messages.stream`).

## Outputs

- `AssistantResult { text, proposal: { pageId, operations } | null, stoppedEarly }`. `proposal` is null when nothing changes.
- `streamDrawingTurn` gives `DrawEvent`s in order: `text` pieces, `drawing-start` (the head: name, style, place, size), one `stroke` per stroke as soon as its object has streamed in (`StrokeScanner` reads the partial input of `draw_picture`), `drawing` (the whole input, checked again), `drawing-change`, or `page-request` (the `change_page` tool). `drawingUIStream` / `drawingResponse` turn them into the AI SDK UI message stream the studio reads (`data-drawing-start` and `data-stroke` transient, `data-drawing` kept, `data-drawing-change`, and for a page request the page assistant's text and `data-proposal`).
- `anthropicModel(client, { model, effort })`: Claude behind `AiModel` (one Messages request a step, the system prompt cached, a refusal is an error); `anthropicMessages` puts tool calls and answers in the Messages API's shape.
- `claudeAssistant({ apiKey, model, registry })`: what the API uses – `drawTurn` and `pageAnswer` (`runAssistant` with Claude; the proposal gets an id and the page version it read).
- `pnpm --filter @ssb/agent dev`: the drawing assistant alone on `http://127.0.0.1:8100/assistant/chat` (CORS for the studio), for the studio's mock with `VITE_AGENT_URL`; the key comes from the root `.env`.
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
- zod (MIT), `@anthropic-ai/sdk` (Apache-2.0, the Messages API), `ai` (Apache-2.0, the UI message stream); `tsx` to run the dev server.

## Rules

- Every operation is checked twice before it can be proposed: its shape with `operationSchema`, then `checkOp` against the page as the earlier proposed operations have made it (the block exists, the child is allowed there, props fit the block's schema, no new rule is broken). Only then is it applied to the working copy and added.
- Operations build on each other: a block inserted by `insert_block` can be changed by the next call.
- At the end, the whole batch is applied to the original page and validated once more; if that ever fails, nothing is proposed.
- Unknown tools and inputs that do not fit get an error answer, never an exception; the loop goes on.
- At most `maxSteps` model requests per turn, so a model that keeps calling tools cannot run forever (`stoppedEarly`).
- No real model, key or network in tests.
- Drawing: the tools are sent as JSON Schema with `eager_input_streaming` on `draw_picture`, so its input is not checked by the API: every stroke is checked with its schema before it is sent, a stroke that does not fit is left out (it gets no index), and the whole input is checked again at the end. A refusal, or a drawing cut off by the token limit before any stroke, is `AssistantUnavailableError`; the API turns an error before the first event into `503`.
- The model is `claude-opus-5-5` unless `ASSISTANT_MODEL` says otherwise, with the server-side fallback on a refusal (`fallbacks: 'default'`); the drawing prompt (`drawingSystemPrompt`, described in docs/api/ai-prompts.md) is cached.

## Done when

- Drawing, with a stand-in stream: the head and each stroke as soon as it closes (input cut into pieces of any size), braces and brackets inside strings, strokes that do not fit left out; the sentence, the strokes and the whole drawing in order; a change of a drawing and a page request; a failing or refusing model; the request (model, cached prompt, tools, effort, the painting in words); the UI message stream's chunks; Claude behind `AiModel`.
- With the fake model: a proposal from reading the outline and changing a heading, the page untouched; wrong operations (empty heading, unknown block, unknown type, a child where none is allowed) answered with errors and left out; insert-then-change works; move and remove; no proposal without changes; tools sent with JSON Schemas; unknown tools and bad input answered; the step limit; a failing model reported as unavailable.

## Out of scope

- Checking the person and the project, and the rate limit: the API's endpoint `POST /projects/{projectId}/assistant/chat` does that and streams what this package gives.
- Retrieval (RAG, pgvector), site operations (colours, fonts).
