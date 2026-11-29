// The sites Worker: serves every published InkSpace site at https://<name>.inkspace.app/.
//
// Each site is one bundle in Workers KV under `site:<name>` (written by @ssb/deploy's
// cloudflareSitesAdapter): "ISB1", the header's length (4 bytes, big-endian), a JSON header
// { files: { path: [offset, length, contentType] } } and the files' bytes. One value per site
// means one KV write per publish and never a mix of two versions.
//
// Bindings (infra/cloudflare/README.md): SITES (KV namespace), BASE_DOMAIN (e.g. inkspace.app),
// DEPLOY_TOKEN (secret). The API deploys on the workers.dev address:
//   PUT    /sites/<name>   body: the bundle     authorization: Bearer <DEPLOY_TOKEN>
//   DELETE /sites/<name>
// GET /health on the workers.dev address answers whether KV can be read (the status page).

const NAME = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const MAX_BUNDLE_BYTES = 25 * 1024 * 1024;
const encoder = new TextEncoder();

const security = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    if (host.endsWith('.workers.dev')) return deployApi(request, env, url);
    const base = env.BASE_DOMAIN.toLowerCase();
    if (host === `www.${base}`) {
      return Response.redirect(`https://${base}${url.pathname}${url.search}`, 301);
    }
    if (!host.endsWith(`.${base}`)) return text(404, 'Not found');
    const name = host.slice(0, -(base.length + 1));
    if (!NAME.test(name)) return notOurs(base);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', ...security } });
    }
    return serveSite(request, env, url, name, base);
  },
};

/** The file a path asks for, as static hosts find it: `/` → index.html, `/a` → a, a/index.html. */
function filesOfPath(pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const parts = path.split('/').filter(Boolean);
  if (parts.some((part) => part === '..' || part === '.' || /[\\:\0]/.test(part))) return null;
  const file = parts.join('/');
  if (!file || path.endsWith('/')) return [file ? `${file}/index.html` : 'index.html'];
  return [file, `${file}/index.html`];
}

function readBundle(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength < 8 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'ISB1') return null;
  const headerLength = new DataView(buffer).getUint32(4);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headerLength)));
  return { files: header.files, start: 8 + headerLength, bytes };
}

async function serveSite(request, env, url, name, base) {
  const { value, metadata } = await env.SITES.getWithMetadata(`site:${name}`, {
    type: 'arrayBuffer',
    cacheTtl: 60,
  });
  if (!value) return notOurs(base);
  const bundle = readBundle(value);
  if (!bundle) return text(500, 'This site could not be read.');
  const version = metadata?.version ?? 'v';
  for (const path of filesOfPath(url.pathname) ?? []) {
    const entry = bundle.files[path];
    if (!entry) continue;
    const [offset, length, type] = entry;
    const etag = `"${version}-${offset}-${length}"`;
    const headers = { 'content-type': type, 'cache-control': 'no-cache', etag, ...security };
    if (matches(request.headers.get('if-none-match'), etag)) {
      return new Response(null, { status: 304, headers });
    }
    const body = bundle.bytes.slice(bundle.start + offset, bundle.start + offset + length);
    return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
  }
  const notFound = bundle.files['404.html'];
  const body = notFound
    ? bundle.bytes.slice(bundle.start + notFound[0], bundle.start + notFound[0] + notFound[1])
    : 'Not found';
  return new Response(body, {
    status: 404,
    headers: { 'content-type': 'text/html; charset=utf-8', ...security },
  });
}

function matches(ifNoneMatch, etag) {
  if (!ifNoneMatch) return false;
  return ifNoneMatch
    .split(',')
    .map((tag) => tag.trim().replace(/^W\//, ''))
    .some((tag) => tag === '*' || tag === etag);
}

async function deployApi(request, env, url) {
  if (url.pathname === '/health' && request.method === 'GET') {
    try {
      await env.SITES.get('health-probe');
      return Response.json({ status: 'ok' });
    } catch {
      return Response.json({ status: 'error' }, { status: 503 });
    }
  }
  const match = /^\/sites\/([^/]+)$/.exec(url.pathname);
  if (!match) return text(404, 'Not found');
  if (!(await authorized(request, env))) return text(401, 'Unauthorized');
  const name = match[1];
  if (!NAME.test(name)) return text(400, 'Not a site name');
  if (request.method === 'DELETE') {
    await env.SITES.delete(`site:${name}`);
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'PUT') return text(405, 'Method not allowed');
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BUNDLE_BYTES) return text(413, 'Too large');
  let bundle;
  try {
    bundle = readBundle(body);
  } catch {
    bundle = null;
  }
  if (!bundle || !bundle.files['index.html']) return text(400, 'Not a site bundle');
  await env.SITES.put(`site:${name}`, body, {
    metadata: { version: Date.now().toString(36), files: Object.keys(bundle.files).length },
  });
  return new Response(null, { status: 204 });
}

async function authorized(request, env) {
  const given = encoder.encode(request.headers.get('authorization') ?? '');
  const expected = encoder.encode(`Bearer ${env.DEPLOY_TOKEN}`);
  if (!env.DEPLOY_TOKEN || given.byteLength !== expected.byteLength) return false;
  return crypto.subtle.timingSafeEqual(given, expected);
}

function notOurs(base) {
  return new Response(
    `<!doctype html><html lang="bg"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Няма такъв сайт</title><body style="font-family:system-ui;max-width:36rem;margin:4rem auto;padding:0 1rem;line-height:1.5"><h1>Няма такъв сайт</h1><p>Този адрес не е на публикуван сайт в InkSpace.</p><p><a href="https://${base}/">Направете своя сайт в InkSpace</a></p></body></html>`,
    { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', ...security } },
  );
}

function text(status, body) {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', ...security },
  });
}
