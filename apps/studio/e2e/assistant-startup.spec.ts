import { expect, test } from '@playwright/test';

test('starting Studio also mounts the snail server, without a standalone agent', async ({
  request,
}) => {
  // Invalid input checks the actual server route without an API key or a model request.
  const response = await request.post('/__assistant/chat', { data: {} });
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ code: 'invalid_drawing_request' });
});
