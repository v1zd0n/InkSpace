import { describe, expect, it } from 'vitest';

import { apiUrl } from '../api/client';
import { loginAsDemo } from '../test/renderApp';

describe('the pictures of a site in the mock API', () => {
  it('know both the start of a job and the questions about it', async () => {
    loginAsDemo();
    const started = await fetch(apiUrl('/projects/demo-blog/assistant/art'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    const asked = await fetch(apiUrl('/projects/demo-blog/assistant/art/job-1'));
    const stopped = await fetch(apiUrl('/projects/demo-blog/assistant/art/job-1'), {
      method: 'DELETE',
    });
    // Without the snail's server in the tests every one says so – none is an unknown address.
    for (const answer of [started, asked, stopped]) {
      expect(answer.status).toBe(503);
      expect(await answer.json()).toMatchObject({ code: 'drawing_service_offline' });
    }
  });
});
