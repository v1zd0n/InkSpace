import { describe, expect, it } from 'vitest';

import { logMailer, memoryMailer } from './mail.js';

describe('mailers', () => {
  const email = { to: 'ana@primer.bg', subject: 'Покана', text: 'Отворете връзката.' };

  it('memoryMailer keeps copies of what it was given', async () => {
    const mailer = memoryMailer();
    await mailer.send(email);
    expect(mailer.sent).toEqual([email]);
    expect(mailer.sent[0]).not.toBe(email);
  });

  it('logMailer writes the address, the subject and the text', async () => {
    const lines: string[] = [];
    await logMailer((line) => lines.push(line)).send(email);
    expect(lines).toEqual(['[email] to ana@primer.bg: Покана\nОтворете връзката.']);
  });
});
