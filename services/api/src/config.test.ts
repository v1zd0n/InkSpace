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

  it("reads the Supabase project of the sign-in, the studio's setting too", () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' }).supabaseUrl).toBeNull();
    expect(
      loadConfig({
        DATABASE_URL: 'postgres://localhost/ssb',
        VITE_SUPABASE_URL: 'https://a.supabase.co',
      }).supabaseUrl,
    ).toBe('https://a.supabase.co');
    expect(
      loadConfig({
        DATABASE_URL: 'postgres://localhost/ssb',
        SUPABASE_URL: 'https://b.supabase.co',
        VITE_SUPABASE_URL: 'https://a.supabase.co',
      }).supabaseUrl,
    ).toBe('https://b.supabase.co');
  });

  it('knows where the studio is, for links in e-mails', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' }).studioUrl).toBe(
      'http://localhost:5173',
    );
    expect(
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', STUDIO_URL: 'https://studio.bg//' })
        .studioUrl,
    ).toBe('https://studio.bg');
  });

  it('emails accessibility reports to the team only when its address is set', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' }).feedbackEmail).toBeNull();
    expect(
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', FEEDBACK_EMAIL: ' ' }).feedbackEmail,
    ).toBeNull();
    expect(
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', FEEDBACK_EMAIL: ' a11y@ssb.bg ' })
        .feedbackEmail,
    ).toBe('a11y@ssb.bg');
  });

  it('sends email through SMTP only when a server is set, and needs a sender then', () => {
    const base = { DATABASE_URL: 'postgres://localhost/ssb' };
    expect(loadConfig(base).mail).toBeNull();
    expect(
      loadConfig({
        ...base,
        SMTP_HOST: ' smtp.example.bg ',
        SMTP_USER: 'no-reply@example.bg',
        SMTP_PASSWORD: 'secret',
        MAIL_FROM: 'InkSpace <no-reply@example.bg>',
      }).mail,
    ).toEqual({
      host: 'smtp.example.bg',
      port: 587,
      user: 'no-reply@example.bg',
      password: 'secret',
      from: 'InkSpace <no-reply@example.bg>',
    });
    expect(
      loadConfig({ ...base, SMTP_HOST: 'relay', SMTP_PORT: '465', MAIL_FROM: 'a@b.bg' }).mail,
    ).toMatchObject({ port: 465, user: null, password: null });
    expect(() => loadConfig({ ...base, SMTP_HOST: 'relay' })).toThrow('MAIL_FROM');
    expect(() =>
      loadConfig({ ...base, SMTP_HOST: 'relay', SMTP_PORT: 'x', MAIL_FROM: 'a@b.bg' }),
    ).toThrow('SMTP_PORT');
  });

  it('publishes sites to <name>.localhost over http and serves them itself in development', () => {
    const { sites } = loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', API_PORT: '4000' });
    expect(sites).toMatchObject({ baseDomain: 'localhost:4000', scheme: 'http', serve: true });
    expect(sites.root).toMatch(/\.sites$/);
  });

  it('reads the sites Worker on Cloudflare: both settings or neither, over https', () => {
    const base = { DATABASE_URL: 'postgres://localhost/ssb' };
    expect(
      loadConfig({
        ...base,
        SITES_CLOUDFLARE_URL: 'https://sites.example.workers.dev/',
        SITES_CLOUDFLARE_TOKEN: 'token',
      }).sites.cloudflare,
    ).toEqual({ deployUrl: 'https://sites.example.workers.dev', token: 'token' });
    expect(() =>
      loadConfig({ ...base, SITES_CLOUDFLARE_URL: 'https://sites.example.workers.dev' }),
    ).toThrow(/both/);
    expect(() =>
      loadConfig({
        ...base,
        SITES_CLOUDFLARE_URL: 'http://sites.example.workers.dev',
        SITES_CLOUDFLARE_TOKEN: 'token',
      }),
    ).toThrow(/https/);
  });

  it('publishes sites to the real domain over https in production, served by the web server', () => {
    const { sites } = loadConfig({
      DATABASE_URL: 'postgres://localhost/ssb',
      NODE_ENV: 'production',
      SITES_DOMAIN: 'sites.example.bg',
      SITES_ROOT: '/srv/sites',
    });
    expect(sites).toEqual({
      root: '/srv/sites',
      baseDomain: 'sites.example.bg',
      scheme: 'https',
      serve: false,
      ipv4: null,
      cnameTarget: null,
      cloudflare: null,
    });
    expect(
      loadConfig({
        DATABASE_URL: 'postgres://localhost/ssb',
        SITES_SERVE: 'true',
        NODE_ENV: 'production',
      }).sites.serve,
    ).toBe(true);
  });

  it("reads the sites' server's IPv4 address for own domains, and refuses anything else", () => {
    const config = (SITES_IPV4: string) =>
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', SITES_IPV4 });
    expect(config(' 203.0.113.10 ').sites.ipv4).toBe('203.0.113.10');
    expect(config('').sites.ipv4).toBeNull();
    expect(() => config('sites.example.bg')).toThrow('SITES_IPV4');
    expect(() => config('2001:db8::1')).toThrow('SITES_IPV4');
  });

  it('reads where own domains point their www, and refuses what is not a host name', () => {
    const config = (SITES_CNAME_TARGET: string) =>
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', SITES_CNAME_TARGET });
    expect(config(' Domains.Example.bg. ').sites.cnameTarget).toBe('domains.example.bg');
    expect(config('').sites.cnameTarget).toBeNull();
    expect(() => config('https://domains.example.bg/')).toThrow('SITES_CNAME_TARGET');
    expect(() => config('localhost')).toThrow('SITES_CNAME_TARGET');
  });

  it('runs the runtime of published sites on port 3002, or where it is told', () => {
    const local = loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' }).runtime;
    expect(local).toMatchObject({ port: 3002, publicUrl: 'http://127.0.0.1:3002' });
    expect(local.manageToken.length).toBeGreaterThanOrEqual(24);
    expect(
      loadConfig({
        DATABASE_URL: 'postgres://localhost/ssb',
        RUNTIME_PORT: '4002',
        RUNTIME_URL: 'https://forms.example.bg/',
        RUNTIME_MANAGE_TOKEN: 'a-word',
      }).runtime,
    ).toEqual({ port: 4002, publicUrl: 'https://forms.example.bg', manageToken: 'a-word' });
  });

  it('finds the vision service on its local port, or where it is told', () => {
    expect(loadConfig({ DATABASE_URL: 'postgres://localhost/ssb' }).visionUrl).toBe(
      'http://127.0.0.1:8000',
    );
    expect(
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', VISION_PORT: '8100' }).visionUrl,
    ).toBe('http://127.0.0.1:8100');
    expect(
      loadConfig({ DATABASE_URL: 'postgres://localhost/ssb', VISION_URL: 'https://v.example/' })
        .visionUrl,
    ).toBe('https://v.example');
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
