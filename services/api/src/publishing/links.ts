import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

import { bareHost, isPublicAddress, publicLookup } from '../webhooks/deliver.js';

/**
 * Trying the links of a published site to other sites. `ok`: it answers; `broken`: a visitor
 * would find nothing there (404, 410, a server error, a name that does not exist, refused);
 * `unchecked`: we could not tell (the site wants a login, refuses robots, is slow, or the
 * address is inside a private network, which is never tried).
 */
export type LinkStatus = 'ok' | 'broken' | 'unchecked';

export interface LinkChecker {
  status(url: string): Promise<LinkStatus>;
}

/** What an answer's status code says about a link. */
export function statusOfCode(code: number): LinkStatus {
  if (code >= 200 && code < 400) return 'ok';
  if (code === 404 || code === 410 || code >= 500) return 'broken';
  return 'unchecked';
}

/** What a failed request says: a name that does not exist or a refused connection is broken. */
export function statusOfError(error: unknown): LinkStatus {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'ENOTFOUND' || code === 'ECONNREFUSED' || code === 'EAI_NONAME') return 'broken';
  return 'unchecked';
}

/** Looks a host name up, as `node:dns` does. */
export type LinkLookup = typeof publicLookup;

export interface HttpLinkCheckerOptions {
  /** How long one try may take (5 s). */
  timeoutMs?: number;
  /** Looks names up; by default only public addresses are allowed (tests allow this computer). */
  lookup?: LinkLookup;
  /** Whether a literal IP address may be tried; by default only public ones. */
  allowAddress?: (address: string) => boolean;
}

/**
 * Tries links with HEAD (and GET when HEAD is not allowed), reading only the status line. Only
 * http and https, only public addresses: the name is looked up once and checked, so a link can
 * never reach our own servers or the cloud's metadata service.
 */
export function httpLinkChecker({
  timeoutMs = 5000,
  lookup = publicLookup,
  allowAddress = isPublicAddress,
}: HttpLinkCheckerOptions = {}): LinkChecker {
  const once = (target: URL, method: 'HEAD' | 'GET') =>
    new Promise<number>((resolve, reject) => {
      const request = target.protocol === 'https:' ? httpsRequest : httpRequest;
      const outgoing = request(
        target,
        {
          method,
          agent: false,
          lookup,
          timeout: timeoutMs,
          headers: { 'user-agent': 'SketchSiteBuilder-LinkCheck/1', accept: '*/*' },
        },
        (response: IncomingMessage) => {
          resolve(response.statusCode ?? 0);
          response.destroy();
        },
      );
      outgoing.on('timeout', () => outgoing.destroy(new Error('No answer in time')));
      outgoing.on('error', reject);
      outgoing.end();
    });

  return {
    async status(url) {
      let target: URL;
      try {
        target = new URL(url);
      } catch {
        return 'broken';
      }
      if (target.protocol !== 'http:' && target.protocol !== 'https:') return 'unchecked';
      const host = bareHost(target.hostname);
      if (isIP(host) && !allowAddress(host)) return 'unchecked';
      try {
        let code = await once(target, 'HEAD');
        if (code === 405 || code === 501) code = await once(target, 'GET');
        return statusOfCode(code);
      } catch (error) {
        return statusOfError(error);
      }
    },
  };
}

/** Answers from a list (tests); any other link is `ok`. */
export function fixedLinkChecker(answers: Record<string, LinkStatus>): LinkChecker {
  return { status: async (url) => answers[url] ?? 'ok' };
}
