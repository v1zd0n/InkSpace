import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '../test/server';
import { api, ApiError, apiUrl, unwrap } from './client';

describe('apiUrl', () => {
  it('builds absolute URLs under /api on the studio origin', () => {
    expect(apiUrl('/projects')).toBe(`${window.location.origin}/api/projects`);
  });
});

describe('unwrap', () => {
  it('returns the data of a successful response', async () => {
    const user = { id: 'u1', email: 'ana@primer.bg', name: 'Ана' };
    server.use(http.get(apiUrl('/auth/me'), () => HttpResponse.json(user)));

    await expect(api.GET('/auth/me').then(unwrap)).resolves.toEqual(user);
  });

  it('throws an ApiError with the code and fields of the error body', async () => {
    server.use(
      http.post(apiUrl('/auth/register'), () =>
        HttpResponse.json(
          { code: 'validation_failed', message: 'Invalid', fields: { email: 'invalid_email' } },
          { status: 400 },
        ),
      ),
    );

    const error = await api
      .POST('/auth/register', { body: { name: 'Ана', email: 'ana', password: '12345678' } })
      .then(unwrap)
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'validation_failed',
      fields: { email: 'invalid_email' },
    });
  });

  it('uses a general code when the error body is not in the API format', async () => {
    server.use(
      http.get(apiUrl('/projects'), () => new HttpResponse('Bad gateway', { status: 502 })),
    );

    const error = await api
      .GET('/projects')
      .then(unwrap)
      .catch((caught: unknown) => caught);

    expect(error).toMatchObject({ status: 502, code: 'unexpected_response', fields: {} });
  });
});
