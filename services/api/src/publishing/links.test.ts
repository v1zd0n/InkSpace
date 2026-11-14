import { lookup as dnsLookup } from 'node:dns';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  fixedLinkChecker,
  httpLinkChecker,
  type LinkLookup,
  statusOfCode,
  statusOfError,
} from './links.js';

describe('what an answer says about a link', () => {
  it('reads status codes', () => {
    expect([200, 204, 301, 308].map(statusOfCode)).toEqual(['ok', 'ok', 'ok', 'ok']);
    expect([404, 410, 500, 503].map(statusOfCode)).toEqual([
      'broken',
      'broken',
      'broken',
      'broken',
    ]);
    expect([401, 403, 429, 418].map(statusOfCode)).toEqual([
      'unchecked',
      'unchecked',
      'unchecked',
      'unchecked',
    ]);
  });

  it('reads failed requests', () => {
    const failure = (code: string) => Object.assign(new Error(code), { code });
    expect(statusOfError(failure('ENOTFOUND'))).toBe('broken');
    expect(statusOfError(failure('ECONNREFUSED'))).toBe('broken');
    expect(statusOfError(failure('ENOTPUBLIC'))).toBe('unchecked');
    expect(statusOfError(new Error('No answer in time'))).toBe('unchecked');
  });
});

describe('httpLinkChecker', () => {
  let server: Server;
  let base: string;
  const methods: string[] = [];

  beforeAll(async () => {
    server = createServer((request, response) => {
      methods.push(`${request.method} ${request.url}`);
      const status =
        request.url === '/missing'
          ? 404
          : request.url === '/private'
            ? 403
            : request.url === '/no-head' && request.method === 'HEAD'
              ? 405
              : 200;
      response.writeHead(status).end('здравей');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://localhost:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  // Tests reach this computer; the real checker refuses it.
  const local = httpLinkChecker({
    lookup: dnsLookup as unknown as LinkLookup,
    allowAddress: () => true,
  });

  it('tries a link with HEAD, and with GET when HEAD is not allowed', async () => {
    expect(await local.status(`${base}/`)).toBe('ok');
    expect(await local.status(`${base}/missing`)).toBe('broken');
    expect(await local.status(`${base}/private`)).toBe('unchecked');
    methods.length = 0;
    expect(await local.status(`${base}/no-head`)).toBe('ok');
    expect(methods).toEqual(['HEAD /no-head', 'GET /no-head']);
  });

  it('never tries addresses inside a private network', async () => {
    const real = httpLinkChecker({ timeoutMs: 1000 });
    methods.length = 0;
    expect(await real.status(`${base}/`)).toBe('unchecked');
    const port = (server.address() as AddressInfo).port;
    expect(await real.status(`http://127.0.0.1:${port}/`)).toBe('unchecked');
    expect(await real.status('http://169.254.169.254/latest/meta-data/')).toBe('unchecked');
    expect(methods).toEqual([]);
    expect(await real.status('ftp://example.com/')).toBe('unchecked');
    expect(await real.status('не е адрес')).toBe('broken');
  });

  it('answers from a list in tests', async () => {
    const fixed = fixedLinkChecker({ 'https://a.bg/': 'broken' });
    expect(await fixed.status('https://a.bg/')).toBe('broken');
    expect(await fixed.status('https://b.bg/')).toBe('ok');
  });
});
