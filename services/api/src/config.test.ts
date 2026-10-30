import { describe, expect, it } from 'vitest';

import { loadConfig, testDatabaseUrl } from './config.js';

describe('loadConfig', () => {
  it('reads the database address, port and cookie setting', () => {
    const config = loadConfig({
      DATABASE_URL: 'postgres://a:b@localhost:5432/ssb',
      API_PORT: '4000',
      NODE_ENV: 'production',
    });
    expect(config).toMatchObject({
      databaseUrl: 'postgres://a:b@localhost:5432/ssb',
      host: '127.0.0.1',
      port: 4000,
      secureCookies: true,
    });
  });

  it('reads the file storage settings, with the local RustFS as the default', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' }).storage).toEqual({
      endpoint: 'http://127.0.0.1:9000',
      region: 'us-east-1',
      accessKeyId: '',
      secretAccessKey: '',
      bucket: 'ssb-assets',
    });
    const config = loadConfig({
      DATABASE_URL: 'postgres://localhost/ssb',
      S3_ENDPOINT: 'https://s3.example.com',
      S3_REGION: 'eu-central-1',
      S3_ACCESS_KEY: 'key',
      S3_SECRET_KEY: 'secret',
      S3_BUCKET: 'pictures',
    });
    expect(config.storage).toEqual({
      endpoint: 'https://s3.example.com',
      region: 'eu-central-1',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      bucket: 'pictures',
    });
  });

  it('reads the provider, key and model of the assistant, and has no assistant without a key', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' }).assistant).toBeNull();
    expect(
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', ANTHROPIC_API_KEY: ' key ' })
        .assistant,
    ).toEqual({ provider: 'claude', apiKey: 'key' });
    expect(
      loadConfig({
        DATABASE_URL: 'postgres://localhost/ssb',
        ASSISTANT_PROVIDER: 'gemini',
        GEMINI_API_KEY: 'key',
      }).assistant,
    ).toEqual({ provider: 'gemini', apiKey: 'key' });
    expect(
      loadConfig({
        DATABASE_URL: 'postgres://localhost/ssb',
        ANTHROPIC_API_KEY: 'key',
        ASSISTANT_MODEL: 'claude-sonnet-5-5',
      }).assistant?.model,
    ).toBe('claude-sonnet-5-5');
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
