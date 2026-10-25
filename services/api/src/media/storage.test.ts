import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  NoSuchKey,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { describe, expect, it } from 'vitest';

import { memoryStorage, s3Storage, type S3Like } from './storage.js';

/** A stand-in for the S3 client that keeps objects in a map and records every command. */
function fakeS3(options: { bucketExists?: boolean } = {}) {
  const objects = new Map<string, { body: Uint8Array; contentType: string }>();
  const commands: string[] = [];
  let bucketExists = options.bucketExists ?? true;
  const client: S3Like = {
    send: async (command: unknown) => {
      commands.push((command as object).constructor.name);
      if (command instanceof HeadBucketCommand) {
        if (!bucketExists) throw Object.assign(new Error('NotFound'), { name: 'NotFound' });
        return {};
      }
      if (command instanceof CreateBucketCommand) {
        bucketExists = true;
        return {};
      }
      if (command instanceof PutObjectCommand) {
        const { Key, Body, ContentType } = command.input;
        objects.set(`${command.input.Bucket}/${Key}`, {
          body: Body as Uint8Array,
          contentType: ContentType ?? '',
        });
        return {};
      }
      if (command instanceof GetObjectCommand) {
        const object = objects.get(`${command.input.Bucket}/${command.input.Key}`);
        if (!object) throw new NoSuchKey({ message: 'no such key', $metadata: {} });
        return {
          ContentType: object.contentType,
          Body: { transformToByteArray: async () => object.body },
        };
      }
      throw new Error('unexpected command');
    },
  };
  return { client, objects, commands };
}

describe('s3Storage', () => {
  it('stores and reads back a file in the bucket', async () => {
    const s3 = fakeS3();
    const storage = s3Storage({ bucket: 'ssb-assets', client: s3.client });
    await storage.put('a.webp', Buffer.from('picture'), 'image/webp');
    expect(s3.objects.get('ssb-assets/a.webp')?.contentType).toBe('image/webp');
    const file = await storage.get('a.webp');
    expect(file?.contentType).toBe('image/webp');
    expect(Buffer.from(file?.bytes ?? []).toString()).toBe('picture');
  });

  it('answers null for a file that does not exist', async () => {
    const storage = s3Storage({ bucket: 'ssb-assets', client: fakeS3().client });
    expect(await storage.get('missing.png')).toBeNull();
  });

  it('creates the bucket once if it is missing', async () => {
    const s3 = fakeS3({ bucketExists: false });
    const storage = s3Storage({ bucket: 'ssb-assets', client: s3.client });
    await storage.ensureReady();
    await storage.ensureReady();
    expect(s3.commands.filter((name) => name === 'CreateBucketCommand')).toHaveLength(1);
  });
});

describe('memoryStorage', () => {
  it('stores and reads back a file', async () => {
    const storage = memoryStorage();
    await storage.ensureReady();
    await storage.put('b.png', Buffer.from('png'), 'image/png');
    expect(await storage.get('b.png')).toMatchObject({ contentType: 'image/png' });
    expect(await storage.get('c.png')).toBeNull();
  });
});
