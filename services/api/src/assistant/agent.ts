/** The snail's server (services/agent): the chat and the pictures of a site, under /assistant. */
export interface AgentClient {
  /**
   * Sends one request to the agent (`path` under /assistant, e.g. `/chat` or `/art/<id>`) and
   * gives its answer as it is, so a streamed answer can be passed on while it comes.
   */
  send(
    path: `/${string}`,
    init: { method: 'GET' | 'POST' | 'DELETE'; body?: unknown; signal?: AbortSignal },
  ): Promise<Response>;
}

/** The agent could not be reached. */
export class AgentUnavailable extends Error {}

export interface HttpAgentOptions {
  /** The agent's address, e.g. http://agent:8100. */
  url: string;
  fetch?: typeof globalThis.fetch;
}

/** The agent over HTTP. */
export function httpAgent({ url, fetch = globalThis.fetch }: HttpAgentOptions): AgentClient {
  const base = `${url.replace(/\/+$/, '')}/assistant`;
  return {
    async send(path, { method, body, signal }) {
      try {
        return await fetch(`${base}${path}`, {
          method,
          ...(body === undefined
            ? {}
            : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
          ...(signal ? { signal } : {}),
        });
      } catch (error) {
        if (signal?.aborted) throw error;
        throw new AgentUnavailable((error as Error).message);
      }
    },
  };
}
