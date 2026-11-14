import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { newBlock } from '@ssb/blocks';
import { createPage } from '@ssb/schema';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildApp } from '../app.js';
import { memoryStorage } from '../media/storage.js';
import { addProjectMember } from '../projects/members.js';
import { createProject, registerUser, saveOperations, useTestApp } from '../test/helpers.js';
import { fixedLinkChecker } from './links.js';
import { subdomainPublisher } from './publish.js';
import { addressOf, blockHolding, type SiteCheckReport } from './siteCheck.js';

describe('the check of the published site', () => {
  const context = useTestApp();
  let app: FastifyInstance;

  beforeAll(async () => {
    const root = mkdtempSync(join(tmpdir(), 'ssb-check-'));
    app = await buildApp({
      db: context.db,
      storage: memoryStorage(),
      publishing: { publisher: subdomainPublisher({ root, baseDomain: 'localhost:3000' }) },
      linkChecker: fixedLinkChecker({
        'https://nyama.example/': 'broken',
        'https://zaklyucheno.example/': 'unchecked',
      }),
      logger: false,
    });
  });
  afterAll(() => app.close());

  const button = (id: string, href: string) =>
    newBlock('button', { id, props: { label: `Към ${id}`, href } });

  it('finds what visitors would trip on, ties it to its block and keeps the report', async () => {
    const owner = await registerUser(app);
    const project = await createProject(app, owner, 'Пекарна Проверка');
    const section = newBlock('section', {
      id: 'main',
      children: [
        newBlock('heading', { id: 'title', props: { text: 'Пекарна', level: 1 } }),
        button('uslugi', '/uslugi/'),
        button('nyama', 'https://nyama.example/'),
        button('zaklyucheno', 'https://zaklyucheno.example/'),
        button('raboti', 'https://raboti.example/'),
      ],
    });
    const saved = await saveOperations(app, owner, project, 0, [
      { type: 'insert', parentId: 'root', index: 0, block: section },
    ]);
    expect(saved.statusCode).toBe(200);
    const url = `/api/projects/${project.id}/site-check`;

    // Nothing is online yet.
    const early = await app.inject({ method: 'POST', url, cookies: owner.cookies });
    expect(early.statusCode).toBe(409);
    expect(early.json()).toMatchObject({ code: 'not_published' });
    expect((await app.inject({ method: 'GET', url, cookies: owner.cookies })).json()).toEqual({
      check: null,
    });

    const published = await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/publish`,
      cookies: owner.cookies,
    });
    expect(published.statusCode).toBe(200);

    const run = await app.inject({ method: 'POST', url, cookies: owner.cookies });
    expect(run.statusCode).toBe(200);
    const report = run.json<SiteCheckReport>();
    expect(report).toMatchObject({
      url: 'https://pekarna-proverka.localhost:3000/',
      pages: 2,
      externalChecked: 3,
      externalSkipped: 0,
    });
    const home = { address: '/', pageId: project.homePageId, pageTitle: 'Начало' };
    expect(report.problems).toEqual([
      {
        kind: 'missingFile',
        level: 'must',
        ...home,
        blockId: 'uslugi',
        detail: '/uslugi/',
      },
      {
        kind: 'brokenExternal',
        level: 'must',
        ...home,
        blockId: 'nyama',
        detail: 'https://nyama.example/',
      },
      {
        kind: 'uncheckedExternal',
        level: 'should',
        ...home,
        blockId: 'zaklyucheno',
        detail: 'https://zaklyucheno.example/',
      },
    ]);

    // The report stays with the publication, for everyone on the team.
    const viewer = await registerUser(app);
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    const kept = await app.inject({ method: 'GET', url, cookies: viewer.cookies });
    expect(kept.json<{ check: SiteCheckReport }>().check).toEqual(report);
    expect((await app.inject({ method: 'POST', url, cookies: viewer.cookies })).statusCode).toBe(
      403,
    );
    const stranger = await registerUser(app);
    expect((await app.inject({ method: 'GET', url, cookies: stranger.cookies })).statusCode).toBe(
      404,
    );

    // A new publication has not been checked yet.
    await app.inject({
      method: 'POST',
      url: `/api/projects/${project.id}/publish`,
      cookies: owner.cookies,
    });
    expect((await app.inject({ method: 'GET', url, cookies: owner.cookies })).json()).toEqual({
      check: null,
    });
  });
});

describe('placing a problem', () => {
  it('turns a file of the site into its address', () => {
    expect(addressOf('index.html')).toBe('/');
    expect(addressOf('za-nas/index.html')).toBe('/za-nas/');
    expect(addressOf('404.html')).toBe('/404.html');
  });

  it('finds the block that holds a link', () => {
    const page = createPage({
      id: 'home',
      title: 'Начало',
      children: [
        newBlock('section', {
          id: 'a',
          children: [newBlock('button', { id: 'b', props: { label: 'X', href: '/za-nas/' } })],
        }),
      ],
    });
    expect(blockHolding(page, '/za-nas/')).toBe('b');
    expect(blockHolding(page, '/drugo/')).toBeUndefined();
    expect(blockHolding(page, '')).toBeUndefined();
  });
});
