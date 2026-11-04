import { isApiRequest } from '../api/apiRequest';

/**
 * A fetch that signs the studio's requests to the API of the projects with the person's
 * Supabase session (`Authorization: Bearer <access token>`), whoever makes them: the typed
 * client, the assistant's chat, uploads. Requests elsewhere, and requests that already say who
 * sends them, go as they are.
 */
export function authorizedFetch(
  fetchFromNetwork: typeof fetch,
  token: () => Promise<string | null>,
  origin: string,
): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);
    if (!isApiRequest(request.url, origin) || request.headers.has('authorization')) {
      return fetchFromNetwork(request);
    }
    const value = await token();
    if (value) request.headers.set('authorization', `Bearer ${value}`);
    return fetchFromNetwork(request);
  };
}
