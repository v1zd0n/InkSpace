import { describe, expect, it } from 'vitest';

import { hashPassword, verifyPassword } from './passwords.js';

describe('passwords', () => {
  it('hashes with argon2id and a new salt every time', async () => {
    const first = await hashPassword('dobra-parola');
    const second = await hashPassword('dobra-parola');
    expect(first).toMatch(/^\$argon2id\$/);
    expect(first).not.toBe(second);
  });

  it('accepts the right password and refuses a wrong one', async () => {
    const hash = await hashPassword('dobra-parola');
    expect(await verifyPassword(hash, 'dobra-parola')).toBe(true);
    expect(await verifyPassword(hash, 'Dobra-parola')).toBe(false);
  });

  it('refuses everything when there is no hash (unknown email), without throwing', async () => {
    expect(await verifyPassword(null, 'dobra-parola')).toBe(false);
  });
});
