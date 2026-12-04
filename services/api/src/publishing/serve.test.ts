import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';

import { etagOf, filesOfPath, matches, noSitePage, serveSites, siteOfHost } from './serve.js';

describe('siteOfHost', () => {
  it('finds the site of a subdomain of the base domain, port included', () => {
    expect(siteOfHost('pekarna.localhost:3000', 'localhost:3000')).toBe('pekarna');
    expect(siteOfHost('Pekarna.LOCALHOST:3000', 'localhost:3000')).toBe('pekarna');
    expect(siteOfHost('pekarna.sites.example.bg', 'sites.example.bg')).toBe('pekarna');
  });

  it('is null for the API itself, other ports, deeper names and our own names', () => {
    expect(siteOfHost('localhost:3000', 'localhost:3000')).toBeNull();
    expect(siteOfHost('127.0.0.1:3000', 'localhost:3000')).toBeNull();
    expect(siteOfHost('pekarna.localhost:5173', 'localhost:3000')).toBeNull();
    expect(siteOfHost('a.b.localhost:3000', 'localhost:3000')).toBeNull();
    expect(siteOfHost('api.localhost:3000', 'localhost:3000')).toBeNull();
    expect(siteOfHost(undefined, 'localhost:3000')).toBeNull();
  });
});

describe('filesOfPath', () => {
  it('finds pages the way static hosts do', () => {
    expect(filesOfPath('/')).toEqual(['index.html']);
    expect(filesOfPath('/za-nas/')).toEqual(['za-nas/index.html']);
    expect(filesOfPath('/za-nas')).toEqual(['za-nas', 'za-nas/index.html']);
    expect(filesOfPath('/media/a.png?v=2')).toEqual(['media/a.png', 'media/a.png/index.html']);
    expect(filesOfPath('/%D0%B0.png')).toEqual(['а.png', 'а.png/index.html']);
  });

  it('refuses paths that try to leave the folder', () => {
    expect(filesOfPath('/../secret')).toBeNull();
    expect(filesOfPath('/a/%2e%2e/%2e%2e/secret')).toBeNull();
    expect(filesOfPath('/a\\..\\b')).toBeNull();
    expect(filesOfPath('/C:/windows')).toBeNull();
    expect(filesOfPath('/%E0%A4%A')).toBeNull();
  });
});

describe('matches', () => {
  it('reads If-None-Match lists, weak tags and *', () => {
    expect(matches(undefined, '"a"')).toBe(false);
    expect(matches('"b", "a"', '"a"')).toBe(true);
    expect(matches('W/"a"', '"a"')).toBe(true);
    expect(matches('*', '"a"')).toBe(true);
    expect(matches('"a-zstd"', '"a"')).toBe(true);
    expect(matches('"b"', '"a"')).toBe(false);
  });
});

describe('serveSites', () => {
  const setup = async () => {
    const root = mkdtempSync(join(tmpdir(), 'ssb-serve-'));
    mkdirSync(join(root, 'pekarna', 'za-nas'), { recursive: true });
    writeFileSync(join(root, 'pekarna', 'index.html'), '<h1>Начало</h1>');
    writeFileSync(join(root, 'pekarna', 'za-nas', 'index.html'), '<h1>За нас</h1>');
    writeFileSync(join(root, 'pekarna', '404.html'), '<h1>Няма я</h1>');
    writeFileSync(join(root, 'secret.txt'), 'not for visitors');
    const app = Fastify();
    serveSites(app, { root, baseDomain: 'localhost:3000' }, async (host) =>
      host === 'www.pekarna.bg'
        ? { site: 'pekarna' }
        : host === 'pekarna.bg'
          ? { redirect: 'https://www.pekarna.bg' }
          : null,
    );
    app.get('/api/health', () => ({ ok: true }));
    const visit = (path: string, host = 'pekarna.localhost:3000', method: 'GET' | 'POST' = 'GET') =>
      app.inject({ method, url: path, headers: { host } });
    return { app, visit };
  };

  it('serves the pages and the 404 page of a site', async () => {
    const { visit } = await setup();
    expect((await visit('/')).body).toBe('<h1>Начало</h1>');
    expect((await visit('/za-nas')).body).toBe('<h1>За нас</h1>');
    const missing = await visit('/nyama');
    expect(missing.statusCode).toBe(404);
    expect(missing.body).toBe('<h1>Няма я</h1>');
    expect((await visit('/', 'drug.localhost:3000')).statusCode).toBe(404);
  });

  it('shows "no such site" when the site is not online, e.g. after it was taken offline', async () => {
    const { visit } = await setup();
    const gone = await visit('/', 'drug.localhost:3000');
    expect(gone.statusCode).toBe(404);
    expect(gone.headers['content-type']).toMatch(/text\/html/);
    expect(gone.body).toContain('<h1>Няма такъв сайт</h1>');
    expect(gone.body).toContain('href="http://localhost:3000/"');
  });

  it('tags each file, so a browser keeps what did not change and sees a new publish at once', async () => {
    const { app, visit } = await setup();
    const first = await visit('/');
    expect(first.headers['cache-control']).toBe('no-cache');
    const etag = String(first.headers.etag);
    expect(etag).toBe(etagOf(Buffer.from('<h1>Начало</h1>')));
    const again = await app.inject({
      url: '/',
      headers: { host: 'pekarna.localhost:3000', 'if-none-match': etag },
    });
    expect(again.statusCode).toBe(304);
    expect(again.body).toBe('');
    // Another page, or the same page after a new publish, has another tag.
    expect((await visit('/za-nas')).headers.etag).not.toBe(etag);
    const stale = await app.inject({
      url: '/',
      headers: { host: 'pekarna.localhost:3000', 'if-none-match': '"old"' },
    });
    expect(stale.statusCode).toBe(200);
  });

  it('never serves files outside the site and only answers GET', async () => {
    const { visit } = await setup();
    const escape = await visit('/%2e%2e/secret.txt');
    expect(escape.statusCode).toBe(404);
    expect(escape.body).not.toContain('not for visitors');
    expect((await visit('/', 'pekarna.localhost:3000', 'POST')).statusCode).toBe(405);
  });

  it('leaves requests for the API alone', async () => {
    const { visit } = await setup();
    const health = await visit('/api/health', 'localhost:3000');
    expect(health.json()).toEqual({ ok: true });
  });

  it("serves a site's own domain at www and moves the bare domain there, path kept", async () => {
    const { visit } = await setup();
    expect((await visit('/za-nas', 'www.pekarna.bg')).body).toBe('<h1>За нас</h1>');
    const bare = await visit('/za-nas?x=1', 'pekarna.bg');
    expect(bare.statusCode).toBe(301);
    expect(bare.headers.location).toBe('https://www.pekarna.bg/za-nas?x=1');
    // A host that is neither a site nor an own domain reaches the API.
    expect((await visit('/api/health', 'studio.example.bg')).json()).toEqual({ ok: true });
  });
});

describe('noSitePage', () => {
  it('is a Bulgarian page that links home and escapes the link', () => {
    const page = noSitePage('https://inkspace.app/');
    expect(page).toContain('<html lang="bg">');
    expect(page).toContain('<a href="https://inkspace.app/">');
    expect(noSitePage('https://x.bg/"><script>')).not.toContain('"><script>');
  });
});
