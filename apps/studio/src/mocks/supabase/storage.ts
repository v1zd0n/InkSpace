import { caller, json } from './auth';
import { isRoomMember } from './rooms';
import type { MockAuthUser, MockState } from './state';

/**
 * The stand-in of Supabase Storage: uploads (one file, or a form with one file as supabase-js
 * sends a Blob), public pictures, downloads and removal, with the rules of the buckets in
 * supabase/migrations (a person writes only in their own folder of `avatars`).
 */

const buckets: Record<string, { public: boolean; maxBytes: number; types: readonly string[] }> = {
  avatars: { public: true, maxBytes: 1_048_576, types: ['image/webp', 'image/png', 'image/jpeg'] },
  rooms: { public: false, maxBytes: 5_242_880, types: ['image/png', 'image/webp'] },
};

function storageError(status: number, error: string, message: string): Response {
  return json({ statusCode: String(status), error, message }, status);
}

const roomOf = (path: string) => path.split('/')[0] ?? '';

/** Whether a person may write this path of a bucket. */
function mayWrite(
  state: MockState,
  user: MockAuthUser | null,
  bucket: string,
  path: string,
): boolean {
  if (!user) return false;
  if (bucket === 'avatars') return path.startsWith(`${user.id}/`);
  if (bucket === 'rooms') return isRoomMember(state, roomOf(path), user.id);
  return false;
}

/** Whether a person may see a file of a bucket that is not public. */
function mayRead(state: MockState, user: MockAuthUser | null, bucket: string, path: string) {
  if (!user) return false;
  return bucket === 'rooms' ? isRoomMember(state, roomOf(path), user.id) : true;
}

async function fileOf(request: Request): Promise<{ type: string; bytes: Uint8Array } | null> {
  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.startsWith('multipart/form-data')) {
    const form = await request.formData();
    for (const value of form.values()) {
      if (typeof value !== 'string') {
        return { type: value.type, bytes: new Uint8Array(await value.arrayBuffer()) };
      }
    }
    return null;
  }
  return {
    type: contentType.split(';')[0] ?? '',
    bytes: new Uint8Array(await request.arrayBuffer()),
  };
}

/** Answers a request to `/storage/v1/…` (`route` is the part after it). */
export async function handleStorage(
  state: MockState,
  request: Request,
  route: string,
): Promise<Response> {
  const method = request.method.toUpperCase();
  const [kind, ...rest] = route.split('/');
  if (kind !== 'object') return storageError(404, 'not_found', 'Not found');

  // GET object/public/<bucket>/<path>: anyone, for public buckets.
  if (method === 'GET' && rest[0] === 'public') {
    const [bucket = '', ...path] = rest.slice(1);
    const file = buckets[bucket]?.public ? state.files.get(`${bucket}/${path.join('/')}`) : null;
    if (!file) return storageError(404, 'not_found', 'Object not found');
    return new Response(file.bytes.slice().buffer, {
      headers: { 'content-type': file.type, 'cache-control': 'no-cache' },
    });
  }

  const user = caller(state, request);

  // DELETE object/<bucket> with { prefixes: [...] }.
  if (method === 'DELETE' && rest.length === 1) {
    const bucket = rest[0] ?? '';
    const input = (await request.json().catch(() => ({}))) as { prefixes?: unknown };
    const paths = Array.isArray(input.prefixes) ? input.prefixes.map(String) : [];
    const removed = paths.filter(
      (path) => mayWrite(state, user, bucket, path) && state.files.delete(`${bucket}/${path}`),
    );
    return json(removed.map((name) => ({ name, bucket_id: bucket })));
  }

  const [bucket = '', ...pathParts] = rest[0] === 'authenticated' ? rest.slice(1) : rest;
  const path = pathParts.join('/');
  const rules = buckets[bucket];
  if (!rules) return storageError(404, 'not_found', 'Bucket not found');

  if (method === 'GET') {
    const file = state.files.get(`${bucket}/${path}`);
    if (!file || (!rules.public && !mayRead(state, user, bucket, path))) {
      return storageError(404, 'not_found', 'Object not found');
    }
    return new Response(file.bytes.slice().buffer, { headers: { 'content-type': file.type } });
  }

  if (method === 'POST' || method === 'PUT') {
    if (!mayWrite(state, user, bucket, path)) {
      return storageError(403, 'Unauthorized', 'new row violates row-level security policy');
    }
    const upsert = request.headers.get('x-upsert') === 'true' || method === 'PUT';
    if (!upsert && state.files.has(`${bucket}/${path}`)) {
      return storageError(409, 'Duplicate', 'The resource already exists');
    }
    const file = await fileOf(request);
    if (!file) return storageError(400, 'invalid_request', 'No file');
    if (!rules.types.includes(file.type)) {
      return storageError(415, 'invalid_mime_type', `mime type ${file.type} is not supported`);
    }
    if (file.bytes.byteLength > rules.maxBytes) {
      return storageError(413, 'Payload too large', 'The object exceeded the maximum allowed size');
    }
    state.files.set(`${bucket}/${path}`, { ...file, owner: user?.id ?? '' });
    return json({ Key: `${bucket}/${path}`, Id: crypto.randomUUID() });
  }

  return storageError(405, 'method_not_allowed', 'Method not allowed');
}
