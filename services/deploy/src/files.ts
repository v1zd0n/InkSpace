import { createHash } from 'node:crypto';

import { DeployError, type SiteFiles } from './types.js';

const encoder = new TextEncoder();

export function toBytes(contents: string | Uint8Array): Uint8Array {
  return typeof contents === 'string' ? encoder.encode(contents) : contents;
}

const types: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json',
  txt: 'text/plain; charset=utf-8',
  xml: 'application/xml',
  woff2: 'font/woff2',
  woff: 'font/woff',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  webmanifest: 'application/manifest+json',
};

export function contentType(path: string): string {
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  return types[extension] ?? 'application/octet-stream';
}

/** SHA-1 in hex: Netlify and Vercel name uploaded files by it to skip ones they already have. */
export function sha1(contents: string | Uint8Array): string {
  return createHash('sha1').update(toBytes(contents)).digest('hex');
}

/** A relative path of plain segments: no `..`, `.`, empty segments, backslashes or drive letters. */
function isSafePath(path: string): boolean {
  if (path.includes('\\') || path.includes(':')) return false;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

/** Refuses a site no host could serve: no home page, or a path that would leave its folder. */
export function checkFiles(files: SiteFiles): void {
  if (!files.has('index.html')) {
    throw new DeployError('no_index', 'The site has no index.html.');
  }
  for (const path of files.keys()) {
    if (!isSafePath(path)) throw new DeployError('bad_path', `Not a safe file path: ${path}`);
  }
}
