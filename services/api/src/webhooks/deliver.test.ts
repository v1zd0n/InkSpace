import { createHmac } from 'node:crypto';
import type { LookupAddress } from 'node:dns';

import { describe, expect, it } from 'vitest';

import {
  bareHost,
  httpsSender,
  isPublicAddress,
  memorySender,
  publicLookup,
  webhookSignature,
} from './deliver.js';

/** publicLookup as a promise: the addresses, or the error. */
const look = (hostname: string, all: boolean) =>
  new Promise<{ error: NodeJS.ErrnoException | null; address: string | LookupAddress[] }>(
    (resolve) => publicLookup(hostname, { all }, (error, address) => resolve({ error, address })),
  );

describe('webhook deliveries', () => {
  it('tells public addresses from private, local and reserved ones', () => {
    for (const address of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '::ffff:8.8.8.8']) {
      expect(isPublicAddress(address)).toBe(true);
    }
    for (const address of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.5',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      '::',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:a00:1',
      'fd00::1',
      'fe80::1',
      'not an address',
    ]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    expect(bareHost('[::1]')).toBe('::1');
    expect(bareHost('example.com')).toBe('example.com');
  });

  it('looks names up, but refuses ones that lead to a private address', async () => {
    expect(await look('8.8.8.8', true)).toEqual({
      error: null,
      address: [{ address: '8.8.8.8', family: 4 }],
    });
    expect((await look('8.8.8.8', false)).address).toBe('8.8.8.8');
    const local = await look('localhost', true);
    expect(local.error?.code).toBe('ENOTPUBLIC');
  });

  it('signs a delivery with HMAC-SHA256 of the timestamp and the body', () => {
    const expected = createHmac('sha256', 'whsec_test').update('1700000000.{"a":1}').digest('hex');
    expect(webhookSignature('whsec_test', '1700000000', '{"a":1}')).toBe(`sha256=${expected}`);
    expect(webhookSignature('other', '1700000000', '{"a":1}')).not.toBe(`sha256=${expected}`);
  });

  it('never sends over plain http or to this computer and private networks', async () => {
    const sender = httpsSender({ timeoutMs: 2000 });
    const delivery = { body: '{}', headers: {} };
    await expect(sender.send({ ...delivery, url: 'http://example.com/' })).rejects.toThrow(
      'https only',
    );
    for (const url of ['https://127.0.0.1/', 'https://[::1]/', 'https://169.254.169.254/x']) {
      await expect(sender.send({ ...delivery, url })).rejects.toThrow('not a public address');
    }
    await expect(sender.send({ ...delivery, url: 'https://localhost:9/' })).rejects.toThrow(
      'not a public address',
    );
  });

  it('keeps deliveries in memory for tests', async () => {
    const sender = memorySender();
    await sender.send({ url: 'https://example.com/', body: '{}', headers: { a: 'b' } });
    expect(sender.sent).toEqual([{ url: 'https://example.com/', body: '{}', headers: { a: 'b' } }]);
  });
});
