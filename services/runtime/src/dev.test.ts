import { afterEach, describe, expect, it } from 'vitest';

import { devRuntime } from './dev.js';

let close: (() => Promise<void>) | undefined;
afterEach(async () => close?.());

describe('devRuntime', () => {
  it('starts with a demo site whose contact form keeps messages and prints the email', async () => {
    const lines: string[] = [];
    const { app, site, manageToken } = await devRuntime({ log: (line) => lines.push(line) });
    close = () => app.close();

    const sent = await app.inject({
      method: 'POST',
      url: `/sites/${site.key}/m/contact-form/submit`,
      headers: { origin: 'http://localhost:5173' },
      payload: { formId: 'form-1', name: 'Ана', email: 'ana@example.bg', message: 'Здравейте' },
    });
    expect(sent.statusCode).toBe(201);
    expect(lines.join('\n')).toContain('Ново съобщение от сайта: Ана');

    const list = await app.inject({
      url: `/manage/sites/${site.siteId}/m/contact-form/submissions`,
      headers: { authorization: `Bearer ${manageToken}` },
    });
    expect(list.json().items).toHaveLength(1);
  });
});
