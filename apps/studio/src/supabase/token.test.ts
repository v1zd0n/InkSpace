import { describe, expect, it } from 'vitest';

import { bearerToken, readToken, unsignedToken } from './token';

describe('access tokens', () => {
  it('reads the claims of a token, names in any script included', () => {
    const token = unsignedToken({
      sub: 'user-1',
      email: 'ana@primer.bg',
      exp: 2_000_000_000,
      user_metadata: { display_name: 'Ана Иванова' },
    });
    expect(token.split('.')).toHaveLength(3);
    expect(readToken(token)).toMatchObject({
      sub: 'user-1',
      email: 'ana@primer.bg',
      user_metadata: { display_name: 'Ана Иванова' },
    });
  });

  it('reads nothing from what is not a token with a subject', () => {
    expect(readToken('sb_publishable_key')).toBeNull();
    expect(readToken('a.b.c')).toBeNull();
    expect(readToken(`x.${btoa(JSON.stringify({ email: 'a@b.bg' }))}.y`)).toBeNull();
    expect(readToken(`x.${btoa('[1,2]')}.y`)).toBeNull();
  });

  it('finds the token of a bearer header', () => {
    expect(bearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(bearerToken('bearer  xyz ')).toBe('xyz');
    expect(bearerToken('Basic abc')).toBeNull();
    expect(bearerToken(null)).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
  });
});
