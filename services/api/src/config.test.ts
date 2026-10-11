import { describe, expect, it } from 'vitest';

import { loadConfig, testDatabaseUrl } from './config.js';

describe('loadConfig', () => {
  it('reads the database address, port and cookie setting', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgres://a:b@localhost:5432/ssb',
      API_PORT: '4000',
      NODE_ENV: 'production',
    });
    expect(config).toEqual({
      databaseUrl: 'postgres://a:b@localhost:5432/ssb',
      host: '127.0.0.1',
      port: 4000,
      secureCookies: true,
    });
  });

  it('uses port 3000 and plain cookies in development', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' });
    expect(config.port).toBe(3000);
    expect(config.secureCookies).toBe(false);
  });

  it('explains what to do when DATABASE_URL is missing', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL.*\.env\.example/);
  });
});

describe('testDatabaseUrl', () => {
  it('adds _test to the database name and keeps everything else', () => {
    expect(testDatabaseUrl('postgres://ssb:secret@localhost:5432/ssb')).toBe(
      'postgres://ssb:secret@localhost:5432/ssb_test',
    );
  });

  it('keeps a name that already ends in _test', () => {
    expect(testDatabaseUrl('postgres://localhost/ssb_test')).toBe('postgres://localhost/ssb_test');
  });

  it('refuses database names that are not plain words', () => {
    expect(() => testDatabaseUrl('postgres://localhost/bad"name')).toThrow(/database name/);
  });
});
