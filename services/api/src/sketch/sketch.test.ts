import fastifyMultipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import {
  createProject,
  multipart,
  registerUser,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import { testImage } from '../test/images.js';
import { maxPhotoBytes } from './routes.js';
import { httpVision, type VisionClient, type VisionReply, VisionUnavailable } from './vision.js';

/** What the vision service answers for a photo of a drawing with one line. */
const strokes = {
  sketch: {
    width: 1280,
    height: 960,
    strokes: [
      {
        id: 's1',
        pointer: 'pen',
        points: [
          [10, 20, 0.5, 0],
          [200, 20, 0.5, 16],
        ],
      },
    ],
    shapes: [],
  },
  sheet: {
    found: true,
    corners: [
      [12, 8],
      [1900, 10],
      [1890, 1400],
      [15, 1395],
    ],
  },
  marks: 1,
};

/** A stand-in vision service that answers every photo with `reply` and keeps what it got. */
function fakeVision(reply: VisionReply | (() => never)) {
  const received: { size: number; contentType: string }[] = [];
  const client: VisionClient = {
    async readPhoto(photo, contentType) {
      received.push({ size: photo.length, contentType });
      return typeof reply === 'function' ? reply() : reply;
    },
  };
  return { client, received };
}

describe('reading a photo of a paper sketch', () => {
  const context = useTestApp();
  const apps: FastifyInstance[] = [];
  afterAll(() => Promise.all(apps.map((app) => app.close())));

  async function appWith(vision: VisionClient | null) {
    const app = await buildApp({ db: context.db, storage: memoryStorage(), vision, logger: false });
    apps.push(app);
    return app;
  }

  function sendPhoto(
    app: FastifyInstance,
    user: TestUser,
    projectId: string,
    bytes: Buffer,
    contentType = 'image/jpeg',
  ) {
    return app.inject({
      method: 'POST',
      url: `/api/projects/${projectId}/sketch/photo`,
      cookies: user.cookies,
      ...multipart(bytes, 'risunka.jpg', contentType),
    });
  }

  it('passes the photo to the vision service and returns the strokes it found', async () => {
    const vision = fakeVision({ status: 200, body: strokes });
    const app = await appWith(vision.client);
    const user = await registerUser(app);
    const project = await createProject(app, user);
    const photo = await testImage(800, 600, 'png');

    const response = await sendPhoto(app, user, project.id, photo, 'image/png');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(strokes);
    expect(vision.received).toEqual([{ size: photo.length, contentType: 'image/png' }]);
  });

  it('passes on what the vision service says about a photo it cannot read', async () => {
    const vision = fakeVision({
      status: 400,
      body: { code: 'not_an_image', message: 'The file is not a photo that can be read.' },
    });
    const app = await appWith(vision.client);
    const user = await registerUser(app);
    const project = await createProject(app, user);

    const response = await sendPhoto(app, user, project.id, await testImage(20, 20));
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('not_an_image');
  });

  it('answers 503 when there is no vision service, it is down, fails or answers nonsense', async () => {
    const down = fakeVision(() => {
      throw new VisionUnavailable('down');
    });
    const failing = fakeVision({ status: 500, body: { detail: 'Internal Server Error' } });
    const nonsense = fakeVision({ status: 200, body: { strokes: 'many' } });
    for (const vision of [null, down.client, failing.client, nonsense.client]) {
      const app = await appWith(vision);
      const user = await registerUser(app);
      const project = await createProject(app, user);
      const response = await sendPhoto(app, user, project.id, await testImage(20, 20));
      expect(response.statusCode).toBe(503);
      expect(response.json().code).toBe('vision_unavailable');
    }
  });

  it('refuses what is not a JPEG, PNG or WebP photo, a missing photo and one over 12 MB', async () => {
    const vision = fakeVision({ status: 200, body: strokes });
    const app = await appWith(vision.client);
    const user = await registerUser(app);
    const project = await createProject(app, user);

    const gif = await sendPhoto(app, user, project.id, await testImage(20, 20, 'gif'), 'image/gif');
    expect(gif.statusCode).toBe(415);
    expect(gif.json().code).toBe('unsupported_type');

    const text = await sendPhoto(app, user, project.id, Buffer.from('a drawing'), 'text/plain');
    expect(text.statusCode).toBe(415);

    const empty = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/sketch/photo`,
      cookies: user.cookies,
      payload: {},
    });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().code).toBe('validation_failed');

    const large = Buffer.concat([await testImage(20, 20), Buffer.alloc(maxPhotoBytes)]);
    const tooLarge = await sendPhoto(app, user, project.id, large);
    expect(tooLarge.statusCode).toBe(413);
    expect(tooLarge.json().code).toBe('too_large');

    expect(vision.received).toEqual([]);
  });

  it('is only for people who may edit the project', async () => {
    const vision = fakeVision({ status: 200, body: strokes });
    const app = await appWith(vision.client);
    const owner = await registerUser(app);
    const viewer = await registerUser(app);
    const stranger = await registerUser(app);
    const project = await createProject(app, owner);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const photo = await testImage(20, 20);

    expect((await sendPhoto(app, viewer, project.id, photo)).statusCode).toBe(403);
    expect((await sendPhoto(app, stranger, project.id, photo)).statusCode).toBe(404);
    expect((await sendPhoto(app, { ...owner, cookies: {} }, project.id, photo)).statusCode).toBe(
      401,
    );
    expect(vision.received).toEqual([]);
  });
});

describe('httpVision', () => {
  let service: FastifyInstance;
  let url: string;
  const got: { field: string; contentType: string; size: number }[] = [];

  beforeAll(async () => {
    // A stand-in for services/vision with the same `POST /photo`.
    service = Fastify();
    await service.register(fastifyMultipart);
    service.post('/photo', async (request, reply) => {
      const part = await request.file();
      const bytes = await part!.toBuffer();
      got.push({ field: part!.fieldname, contentType: part!.mimetype, size: bytes.length });
      if (bytes.length === 1) {
        return reply.code(415).send({ code: 'unsupported_type', message: 'No.' });
      }
      return strokes;
    });
    url = await service.listen({ host: '127.0.0.1', port: 0 });
  });
  afterAll(() => service.close());

  it('sends the photo as the multipart field "file" and returns the answer', async () => {
    const photo = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
    expect(await httpVision({ url: `${url}/` }).readPhoto(photo, 'image/jpeg')).toEqual({
      status: 200,
      body: strokes,
    });
    expect(got.at(-1)).toEqual({ field: 'file', contentType: 'image/jpeg', size: 6 });
    expect(await httpVision({ url }).readPhoto(new Uint8Array([1]), 'image/png')).toEqual({
      status: 415,
      body: { code: 'unsupported_type', message: 'No.' },
    });
  });

  it('says the service is unavailable when nothing answers at its address', async () => {
    const closed = Fastify();
    const address = await closed.listen({ host: '127.0.0.1', port: 0 });
    await closed.close();
    await expect(
      httpVision({ url: address }).readPhoto(new Uint8Array([1]), 'image/png'),
    ).rejects.toBeInstanceOf(VisionUnavailable);
  });
});
