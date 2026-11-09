import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export interface StoredFile {
  bytes: Uint8Array;
  contentType: string;
}

/** Where uploaded files are kept. The API only needs these three things from a store. */
export interface FileStorage {
  /** Creates what the store needs (e.g. the bucket) if it is missing. Safe to call often. */
  ensureReady(): Promise<void>;
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** The file, or null if there is none with this key. */
  get(key: string): Promise<StoredFile | null>;
  /** Deletes the files; keys that do not exist are fine. */
  delete(keys: readonly string[]): Promise<void>;
}

/** The part of the S3 client we use, so tests can pass a stand-in. */
export interface S3Like {
  send(command: unknown): Promise<unknown>;
}

export interface S3Options {
  bucket: string;
  /** A ready client (tests); otherwise one is made from the settings below. */
  client?: S3Like;
  /** e.g. http://localhost:9000 for the RustFS of docker-compose.yml. */
  endpoint?: string;
  region?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

/** Files in an S3-compatible store: RustFS locally, any S3 service in production. */
export function s3Storage(options: S3Options): FileStorage {
  const client: S3Like =
    options.client ??
    new S3Client({
      endpoint: options.endpoint,
      region: options.region ?? 'us-east-1',
      // RustFS and MinIO serve buckets under the path, not as sub-domains.
      forcePathStyle: true,
      credentials:
        options.accessKeyId && options.secretAccessKey
          ? { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey }
          : undefined,
    });
  const Bucket = options.bucket;
  let ready: Promise<void> | undefined;

  return {
    ensureReady() {
      ready ??= (async () => {
        try {
          await client.send(new HeadBucketCommand({ Bucket }));
        } catch {
          await client.send(new CreateBucketCommand({ Bucket }));
        }
      })().catch((error: unknown) => {
        ready = undefined;
        throw error;
      });
      return ready;
    },

    async put(key, bytes, contentType) {
      await client.send(
        new PutObjectCommand({ Bucket, Key: key, Body: bytes, ContentType: contentType }),
      );
    },

    async get(key) {
      try {
        const answer = (await client.send(new GetObjectCommand({ Bucket, Key: key }))) as {
          ContentType?: string;
          Body?: { transformToByteArray(): Promise<Uint8Array> };
        };
        if (!answer.Body) return null;
        return {
          bytes: await answer.Body.transformToByteArray(),
          contentType: answer.ContentType ?? 'application/octet-stream',
        };
      } catch (error) {
        if (error instanceof NoSuchKey) return null;
        throw error;
      }
    },

    async delete(keys) {
      // S3 deletes at most 1000 objects per request.
      for (let start = 0; start < keys.length; start += 1000) {
        const answer = (await client.send(
          new DeleteObjectsCommand({
            Bucket,
            Delete: {
              Objects: keys.slice(start, start + 1000).map((Key) => ({ Key })),
              Quiet: true,
            },
          }),
        )) as { Errors?: { Key?: string; Message?: string }[] };
        if (answer.Errors?.length) {
          throw new Error(`Could not delete ${answer.Errors.map((e) => e.Key).join(', ')}`);
        }
      }
    },
  };
}

/** Files in memory: for tests, never for real data (everything is lost on restart). */
export function memoryStorage(): FileStorage & { files: Map<string, StoredFile> } {
  const files = new Map<string, StoredFile>();
  return {
    files,
    ensureReady: async () => {},
    put: async (key, bytes, contentType) => {
      files.set(key, { bytes, contentType });
    },
    get: async (key) => files.get(key) ?? null,
    delete: async (keys) => {
      for (const key of keys) files.delete(key);
    },
  };
}
