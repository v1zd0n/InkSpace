/** One message of the conversation the model sees. */
export type ChatMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content?: string; toolCalls?: ToolCall[] }
  | { role: 'tool'; toolCallId: string; content: string };

export interface ToolCall {
  id: string;
  name: string;
  input: unknown;
}

/** A tool as the model is told about it: a name, what it does and its input as JSON Schema. */
export interface ToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ModelRequest {
  system: string;
  messages: ChatMessage[];
  tools: ToolSpec[];
}

/** One answer of the model: some text, and the tools it wants to call (none = finished). */
export interface ModelTurn {
  text?: string;
  toolCalls: ToolCall[];
  task?: 'page' | 'chat' | 'drawing' | 'site';
  done?: boolean;
}

/**
 * The AI model behind the assistant. A real provider (with its key in `.env`) is one class
 * with this method; tests use `fakeModel`, so no test needs a key or the internet.
 */
export interface AiModel {
  generate(request: ModelRequest): Promise<ModelTurn>;
}

type Step = ModelTurn | ((request: ModelRequest) => ModelTurn);

/**
 * A model that answers from a script: the n-th request gets the n-th step (a turn, or a
 * function of the request). A function alone answers every request. Requests are recorded.
 */
export function fakeModel(script: Step[] | ((request: ModelRequest) => ModelTurn)) {
  const requests: ModelRequest[] = [];
  const model: AiModel & { requests: ModelRequest[] } = {
    requests,
    async generate(request) {
      requests.push(structuredClone(request));
      const step = typeof script === 'function' ? script : script[requests.length - 1];
      if (!step) return { text: '', toolCalls: [] };
      return typeof step === 'function' ? step(request) : structuredClone(step);
    },
  };
  return model;
}
