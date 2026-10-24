import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { addProjectMember } from '../projects/members.js';
import { createProject, registerUser, type TestUser, useTestApp } from '../test/helpers.js';
import { testImage } from '../test/images.js';
import { maxUploadBytes, variantWidths } from './images.js';

const boundary = '----ssb-test-boundary';

/** A multipart/form-data body with one file in the field `file`, like a browser sends. */
function multipart(bytes: Buffer, filename: string, contentType: string, field = 'file') {
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\n` +
      `Content-Type: ${contentType}\r\n\r\n`,
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    payload: Buffer.concat([head, bytes, tail]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

describe('media uploads', () => {
  const context = useTestApp();

  async function upload(
    user: TestUser,
    projectId: string,
    bytes: Buffer,
    filename = 'snimka.jpg',
    contentType = 'image/jpeg',
  ) {
    return context.app.inject({
      method: 'POST',
      url: `/api/projects/${projectId}/media`,
      cookies: user.cookies,
      ...multipart(bytes, filename, contentType),
    });
  }

  it('stores a picture with smaller versions and serves it at its address', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const response = await upload(user, project.id, await testImage(1000, 500));
    expect(response.statusCode).toBe(201);
    const media = response.json();
    expect(media).toMatchObject({
      id: expect.any(String),
      url: expect.stringMatching(/^\/media\/[0-9a-f-]{36}\.jpg$/),
      contentType: 'image/jpeg',
      size: expect.any(Number),
      width: 1000,
      height: 500,
    });
    expect(media.variants.map((variant: { width: number }) => variant.width)).toEqual(
      variantWidths.filter((width) => width < 1000),
    );

    const file = await context.app.inject({ method: 'GET', url: media.url });
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toBe('image/jpeg');
    expect(file.headers['cache-control']).toMatch(/immutable/);
    expect(file.headers['x-content-type-options']).toBe('nosniff');
    expect(file.rawPayload.length).toBe(media.size);

    const variant = await context.app.inject({ method: 'GET', url: media.variants[0].url });
    expect(variant.statusCode).toBe(200);
    expect(variant.headers['content-type']).toBe('image/webp');
    expect((await sharp(variant.rawPayload).metadata()).width).toBe(media.variants[0].width);
  });

  it('trusts the bytes, not the name or type the browser gives', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const png = await testImage(20, 20, 'png');
    const response = await upload(user, project.id, png, 'picture.jpg', 'image/jpeg');
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ contentType: 'image/png' });
    expect(response.json().url).toMatch(/\.png$/);
  });

  it('refuses a file that is not a JPEG, PNG, WebP or GIF picture (415)', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    const response = await upload(user, project.id, svg, 'logo.svg', 'image/svg+xml');
    expect(response.statusCode).toBe(415);
    expect(response.json()).toMatchObject({ code: 'unsupported_type' });
  });

  it('refuses a broken picture (400 not_an_image)', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const broken = (await testImage(50, 50, 'png')).subarray(0, 40);
    const response = await upload(user, project.id, broken, 'broken.png', 'image/png');
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'not_an_image' });
  });

  it('refuses a file larger than 8 MB (413)', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const big = Buffer.concat([await testImage(10, 10), Buffer.alloc(maxUploadBytes)]);
    const response = await upload(user, project.id, big);
    expect(response.statusCode).toBe(413);
    expect(response.json()).toMatchObject({ code: 'too_large' });
  });

  it('needs a file in the field "file" (400)', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const response = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/media`,
      cookies: user.cookies,
      ...multipart(await testImage(10, 10), 'a.jpg', 'image/jpeg', 'picture'),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ code: 'validation_failed' });
  });

  it('needs a multipart body (400)', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const response = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/media`,
      cookies: user.cookies,
      payload: { file: 'nope' },
    });
    expect(response.statusCode).toBe(400);
  });

  it('needs a session (401)', async () => {
    const user = await registerUser(context.app);
    const project = await createProject(context.app, user);
    const response = await upload({ ...user, cookies: {} }, project.id, await testImage(10, 10));
    expect(response.statusCode).toBe(401);
  });

  it('lets editors upload, but not viewers (403) or strangers (404)', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const stranger = await registerUser(context.app);
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const picture = await testImage(10, 10);
    expect((await upload(editor, project.id, picture)).statusCode).toBe(201);
    expect((await upload(viewer, project.id, picture)).statusCode).toBe(403);
    expect((await upload(stranger, project.id, picture)).statusCode).toBe(404);
  });

  it('answers 404 for files that do not exist or have a strange name', async () => {
    for (const url of [
      '/media/00000000-0000-4000-8000-000000000000.jpg',
      '/media/..%2F..%2Fetc%2Fpasswd',
      '/media/not-a-picture.exe',
    ]) {
      const response = await context.app.inject({ method: 'GET', url });
      expect(response.statusCode, url).toBe(404);
    }
  });
});
