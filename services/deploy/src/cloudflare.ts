import { checkFiles, contentType, toBytes } from './files.js';
import { isValidSubdomain, subdomainUrl } from './subdomain.js';
import { DeployError, type DeployAdapter, type SiteFiles } from './types.js';

/**
 * The sites' Worker on Cloudflare (infra/cloudflare/sites): every published site is one bundle
 * in Workers KV, served at `https://<name>.<baseDomain>/`.
 */
export interface CloudflareSitesOptions {
  /** The Worker's deploy address, e.g. `https://inkspace-sites.<account>.workers.dev`. */
  deployUrl: string;
  /** The Worker's `DEPLOY_TOKEN` secret. Sent only in the `authorization` header. */
  token: string;
  /** The shared domain, e.g. `inkspace.app`: `pekarna` → `https://pekarna.inkspace.app/`. */
  baseDomain: string;
  fetch?: typeof globalThis.fetch;
}

/** Workers KV keeps values of up to 25 MiB. */
export const MAX_BUNDLE_BYTES = 25 * 1024 * 1024;

const MAGIC = [0x49, 0x53, 0x42, 0x31]; // "ISB1"

/**
 * One site as one value, so publishing writes KV once and visitors never get a mix of two
 * versions: "ISB1", the header's length (4 bytes, big-endian), the header as JSON
 * (`{ files: { path: [offset, length, contentType] } }`, offsets from the data's start), the data.
 */
export function bundleSite(files: SiteFiles): Uint8Array {
  const entries: Record<string, [number, number, string]> = {};
  const parts: Uint8Array[] = [];
  let offset = 0;
  for (const [path, contents] of files) {
    const bytes = toBytes(contents);
    entries[path] = [offset, bytes.byteLength, contentType(path)];
    parts.push(bytes);
    offset += bytes.byteLength;
  }
  const header = new TextEncoder().encode(JSON.stringify({ files: entries }));
  const bundle = new Uint8Array(8 + header.byteLength + offset);
  bundle.set(MAGIC, 0);
  new DataView(bundle.buffer).setUint32(4, header.byteLength);
  bundle.set(header, 8);
  let at = 8 + header.byteLength;
  for (const part of parts) {
    bundle.set(part, at);
    at += part.byteLength;
  }
  return bundle;
}

/** The files of a bundle, as `bundleSite` wrote them (the Worker reads it the same way). */
export function unbundleSite(bundle: Uint8Array): Map<string, Uint8Array> {
  if (bundle.byteLength < 8 || MAGIC.some((byte, i) => bundle[i] !== byte)) {
    throw new Error('Not a site bundle');
  }
  const view = new DataView(bundle.buffer, bundle.byteOffset, bundle.byteLength);
  const headerLength = view.getUint32(4);
  const header = JSON.parse(new TextDecoder().decode(bundle.subarray(8, 8 + headerLength))) as {
    files: Record<string, [number, number, string]>;
  };
  const start = 8 + headerLength;
  return new Map(
    Object.entries(header.files).map(([path, [offset, length]]) => [
      path,
      bundle.subarray(start + offset, start + offset + length),
    ]),
  );
}

async function call(
  options: CloudflareSitesOptions,
  method: 'PUT' | 'DELETE',
  site: string,
  body?: Uint8Array,
): Promise<void> {
  const fetch = options.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await fetch(`${options.deployUrl.replace(/\/+$/, '')}/sites/${site}`, {
      method,
      headers: {
        authorization: `Bearer ${options.token}`,
        ...(body && { 'content-type': 'application/octet-stream' }),
      },
      ...(body && { body }),
    });
  } catch {
    throw new DeployError('network', 'The sites Worker could not be reached.');
  }
  if (response.status === 401) {
    throw new DeployError('unauthorized', 'The sites Worker refused the deploy token.');
  }
  if (!response.ok) {
    throw new DeployError('host_failed', `The sites Worker answered ${response.status}.`);
  }
}

/** Publishes a site to the Worker; it is online at `https://<name>.<baseDomain>/`. */
export function cloudflareSitesAdapter(options: CloudflareSitesOptions): DeployAdapter {
  return {
    name: 'cloudflare',
    async deploy({ site, files }) {
      checkFiles(files);
      if (!isValidSubdomain(site)) {
        throw new DeployError('bad_site_name', `Not a valid site name: ${site}`);
      }
      const bundle = bundleSite(files);
      if (bundle.byteLength > MAX_BUNDLE_BYTES) {
        throw new DeployError('host_failed', 'The site is larger than 25 MiB.');
      }
      await call(options, 'PUT', site, bundle);
      return {
        adapter: 'cloudflare',
        id: `${site}-${Date.now()}`,
        url: subdomainUrl(site, { baseDomain: options.baseDomain }),
        fileCount: files.size,
      };
    },
  };
}

/** Takes a site off the Worker; nothing happens for a site that is not there. */
export async function removeCloudflareSite(
  options: CloudflareSitesOptions,
  site: string,
): Promise<void> {
  if (!isValidSubdomain(site)) return;
  await call(options, 'DELETE', site);
}
