import { inflateRawSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import { createProject, multipart, registerUser, useTestApp } from '../test/helpers.js';
import { testImage } from '../test/images.js';

/** The files of a ZIP by name (its local headers; stored or deflated, as @ssb/deploy writes). */
function unzip(zip: Buffer): Record<string, Buffer> {
  const files: Record<string, Buffer> = {};
  let at = 0;
  while (zip.readUInt32LE(at) === 0x04034b50) {
    const method = zip.readUInt16LE(at + 8);
    const size = zip.readUInt32LE(at + 18);
    const nameLength = zip.readUInt16LE(at + 26);
    const extraLength = zip.readUInt16LE(at + 28);
    const name = zip.toString('utf8', at + 30, at + 30 + nameLength);
    const start = at + 30 + nameLength + extraLength;
    const data = zip.subarray(start, start + size);
    files[name] = method === 8 ? inflateRawSync(data) : data;
    at = start + size;
  }
  return files;
}

describe('downloading a site', () => {
  // No publisher: downloading works where publishing is not set up.
  const context = useTestApp({ storage: memoryStorage() });

  const download = (cookies: Record<string, string>, projectId: string) =>
    context.app.inject({ method: 'GET', url: `/api/projects/${projectId}/export`, cookies });

  it('gives the whole site in one ZIP, built as it would go online', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна Слънце');
    const upload = await context.app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/media`,
      cookies: owner.cookies,
      ...multipart(await testImage(64, 64), 'ikona.png', 'image/png'),
    });
    const icon = upload.json<{ url: string }>().url.replace(/^\/media\//, '');
    await context.app.inject({
      method: 'PUT',
      url: `/api/projects/${project.id}/icon`,
      cookies: owner.cookies,
      payload: { icon },
    });

    const response = await download(owner.cookies, project.id);
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('application/zip');
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="pekarna-slantse.zip"',
    );
    const files = unzip(response.rawPayload);
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        'index.html',
        '404.html',
        'robots.txt',
        'site.webmanifest',
        `media/${icon}`,
      ]),
    );
    expect(files['index.html']!.toString('utf8')).toContain(
      `<link rel="icon" href="/media/${icon}">`,
    );
  });

  it('is for editors and owners of the project only', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    const viewer = await registerUser(context.app);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const editor = await registerUser(context.app);
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    expect((await download(viewer.cookies, project.id)).statusCode).toBe(403);
    expect((await download(editor.cookies, project.id)).statusCode).toBe(200);
    const stranger = await registerUser(context.app);
    expect((await download(stranger.cookies, project.id)).statusCode).toBe(404);
    expect(
      (await context.app.inject({ method: 'GET', url: `/api/projects/${project.id}/export` }))
        .statusCode,
    ).toBe(401);
  });
});
