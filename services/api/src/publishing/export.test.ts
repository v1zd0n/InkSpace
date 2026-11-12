import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { addProjectMember } from '../projects/members.js';
import { createProject, registerUser, useTestApp } from '../test/helpers.js';

describe('GET /projects/{projectId}/export', () => {
  // The runtime is set up, to show the ZIP does not use it.
  const context = useTestApp({
    publishing: {
      publisher: {
        urlOf: (name) => `https://${name}.sites.example.bg/`,
        deploy: async (name) => `https://${name}.sites.example.bg/`,
        remove: async () => {},
      },
      runtimeUrl: 'https://forms.example.bg',
    },
  });

  const download = (cookies: Record<string, string>, projectId: string) =>
    context.app.inject({ method: 'GET', url: `/api/projects/${projectId}/export`, cookies });

  it('gives the site as a ZIP of static files, without our runtime', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна Роза');
    const answer = await download(owner.cookies, project.id);

    expect(answer.statusCode).toBe(200);
    expect(answer.headers['content-type']).toBe('application/zip');
    expect(answer.headers['content-disposition']).toBe(
      `attachment; filename="site.zip"; filename*=UTF-8''pekarna-roza.zip`,
    );
    const files = unzipSync(new Uint8Array(answer.rawPayload));
    expect(Object.keys(files)).toContain('index.html');
    expect(Object.keys(files)).toContain('404.html');
    const home = strFromU8(files['index.html']!);
    expect(home).toContain('<html');
    // Forms and the visit counter only work on our addresses, so nothing points at the runtime.
    expect(home).not.toContain('forms.example.bg');
    expect(home).not.toMatch(/\/sites\/site_/);
  });

  it('is for editors and owners; viewers 403, strangers 404, no session 401', async () => {
    const owner = await registerUser(context.app);
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const stranger = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    expect((await download(editor.cookies, project.id)).statusCode).toBe(200);
    expect((await download(viewer.cookies, project.id)).statusCode).toBe(403);
    expect((await download(stranger.cookies, project.id)).statusCode).toBe(404);
    expect((await download({}, project.id)).statusCode).toBe(401);
  });
});

describe('GET /projects/{projectId}/export without publishing set up', () => {
  const context = useTestApp();

  it('still works: it needs no host', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner);
    const answer = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/export`,
      cookies: owner.cookies,
    });
    expect(answer.statusCode).toBe(200);
  });
});
