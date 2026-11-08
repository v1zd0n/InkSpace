import { createHmac } from 'node:crypto';
import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from 'node:dns';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';

/**
 * Sending webhooks. Every delivery is a POST of JSON to an https address, signed with the
 * webhook's secret. Addresses inside private networks (this computer, the office network, the
 * cloud's metadata service) are refused when the name is looked up, so a webhook can never be
 * used to reach our own servers.
 */

export interface WebhookDelivery {
  url: string;
  body: string;
  headers: Record<string, string>;
}

export interface WebhookSender {
  /** Sends one delivery; fails when it cannot be sent or the receiver does not answer 2xx. */
  send(delivery: WebhookDelivery): Promise<void>;
}

// Two lists: Node also checks IPv4 addresses against IPv6 rules for mapped addresses.
const blockedV4 = new BlockList();
const blockedV6 = new BlockList();
const privateV4: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];
const privateV6: [string, number][] = [
  // ::, ::1 and the old IPv4-compatible addresses.
  ['::', 96],
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
];
for (const [network, prefix] of privateV4) blockedV4.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of privateV6) blockedV6.addSubnet(network, prefix, 'ipv6');

/** The IPv4 address inside an IPv4-mapped IPv6 address (`::ffff:7f00:1` → `127.0.0.1`). */
function mappedV4(address: string): string | null {
  const match = /^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/i.exec(address);
  if (!match) return null;
  if (match[1]) return match[1];
  const high = parseInt(match[2]!, 16);
  const low = parseInt(match[3]!, 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

/** Whether an IP address is on the public internet (not private, local or reserved). */
export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blockedV4.check(address, 'ipv4');
  if (family !== 6) return false;
  const inner = mappedV4(address);
  if (inner) return isPublicAddress(inner);
  // Any other way of writing an IPv4 address in IPv6 is refused.
  if (/^::ffff:/i.test(address)) return false;
  return !blockedV6.check(address, 'ipv6');
  return false;
}

/** A host name or IP address without the brackets of an IPv6 address in a URL. */
export const bareHost = (hostname: string) => hostname.replace(/^\[(.*)\]$/, '$1');

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

/**
 * Looks a name up like the system does, but fails when any of its addresses is not public, so
 * the connection only ever goes to an address that was checked (no second lookup to trick).
 */
export function publicLookup(
  hostname: string,
  options: LookupOptions,
  callback: LookupCallback,
): void {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    if (addresses.length === 0 || addresses.some(({ address }) => !isPublicAddress(address))) {
      const refused: NodeJS.ErrnoException = new Error(`${hostname} is not a public address`);
      refused.code = 'ENOTPUBLIC';
      return callback(refused, []);
    }
    const [first] = addresses as [LookupAddress];
    if (options.all) return callback(null, addresses);
    return callback(null, first.address, first.family);
  });
}

/** The signature of a delivery: HMAC-SHA256 of `<timestamp>.<body>` with the secret. */
export function webhookSignature(secret: string, timestamp: string, body: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
}

/** Sends deliveries over https to public addresses only, waiting at most `timeoutMs`. */
export function httpsSender({ timeoutMs = 5000 }: { timeoutMs?: number } = {}): WebhookSender {
  return {
    send({ url, body, headers }) {
      const target = new URL(url);
      const host = bareHost(target.hostname);
      if (target.protocol !== 'https:') {
        return Promise.reject(new Error('Webhooks are sent over https only'));
      }
      // A literal IP address is never looked up, so it is checked here.
      if (isIP(host) && !isPublicAddress(host)) {
        return Promise.reject(new Error(`${host} is not a public address`));
      }
      return new Promise((resolve, reject) => {
        const outgoing = request(
          target,
          {
            method: 'POST',
            agent: false,
            lookup: publicLookup,
            timeout: timeoutMs,
            headers: {
              'content-type': 'application/json',
              'content-length': String(Buffer.byteLength(body)),
              'user-agent': 'SketchSiteBuilder-Webhooks/1',
              ...headers,
            },
          },
          (response) => {
            response.resume();
            const status = response.statusCode ?? 0;
            if (status >= 200 && status < 300) resolve();
            else reject(new Error(`The receiver answered ${status}`));
          },
        );
        outgoing.on('timeout', () => outgoing.destroy(new Error('The receiver did not answer')));
        outgoing.on('error', reject);
        outgoing.end(body);
      });
    },
  };
}

/** Keeps the deliveries in a list instead of sending them (tests). */
export function memorySender(): WebhookSender & { sent: WebhookDelivery[] } {
  const sent: WebhookDelivery[] = [];
  return {
    sent,
    async send(delivery) {
      sent.push(structuredClone(delivery));
    },
  };
}
