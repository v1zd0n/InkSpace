import { describe, expect, it, vi } from 'vitest';

import { isApiRequest, mockMissingHeader, recoveringFetch } from './mockRecovery';

const origin = 'http://localhost:5173';

function missing() {
  return new Response(null, { status: 503, headers: { [mockMissingHeader]: '1' } });
}

describe('isApiRequest', () => {
  it('knows the API of this origin from everything else', () => {
    expect(isApiRequest(`${origin}/api/projects`, origin)).toBe(true);
    expect(isApiRequest('/api/projects', origin)).toBe(true);
    expect(isApiRequest(`${origin}/src/main.tsx`, origin)).toBe(false);
    expect(isApiRequest(`${origin}/apis`, origin)).toBe(false);
    expect(isApiRequest('http://127.0.0.1:8100/api/x', origin)).toBe(false);
  });
});

describe('recoveringFetch', () => {
  it('brings the mock back and asks again when the dev server answered', async () => {
    const network = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(missing())
      .mockResolvedValueOnce(Response.json({ ok: true }));
    const reactivate = vi.fn(() => Promise.resolve());
    const fetcher = recoveringFetch(network, reactivate, origin);

    const response = await fetcher(`${origin}/api/projects/1/assistant/chat`, {
      method: 'POST',
      body: JSON.stringify({ said: 'нарисувай ракета' }),
    });

    expect(await response.json()).toEqual({ ok: true });
    expect(reactivate).toHaveBeenCalledOnce();
    const asked = network.mock.calls[1]?.[0] as Request;
    expect(asked.method).toBe('POST');
    expect(await asked.text()).toBe('{"said":"нарисувай ракета"}');
  });

  it('leaves answers of the mock and requests elsewhere alone', async () => {
    const network = vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ mock: true })));
    const reactivate = vi.fn(() => Promise.resolve());
    const fetcher = recoveringFetch(network, reactivate, origin);

    await fetcher(`${origin}/api/projects`);
    await fetcher(`${origin}/src/main.tsx`);

    expect(network).toHaveBeenCalledTimes(2);
    expect(reactivate).not.toHaveBeenCalled();
  });

  it('reactivates once for requests that fail together', async () => {
    const network = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(missing())
      .mockResolvedValueOnce(missing())
      .mockImplementation(() => Promise.resolve(Response.json({})));
    let done = () => undefined as void;
    const reactivate = vi.fn(() => new Promise<void>((resolve) => (done = resolve)));
    const fetcher = recoveringFetch(network, reactivate, origin);

    const first = fetcher(`${origin}/api/a`);
    const second = fetcher(`${origin}/api/b`);
    await vi.waitFor(() => expect(network).toHaveBeenCalledTimes(2));
    done();
    await Promise.all([first, second]);

    expect(reactivate).toHaveBeenCalledOnce();
    expect(network).toHaveBeenCalledTimes(4);
  });

  it('gives the first answer back when the mock cannot come back', async () => {
    const network = vi.fn<typeof fetch>(() => Promise.resolve(missing()));
    const fetcher = recoveringFetch(network, () => Promise.reject(new Error('no worker')), origin);

    const response = await fetcher(`${origin}/api/projects`);

    expect(response.status).toBe(503);
    expect(network).toHaveBeenCalledOnce();
  });
});
