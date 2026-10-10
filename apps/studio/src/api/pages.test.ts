import { createBlock, defaultTokens } from '@ssb/schema';
import { describe, expect, it } from 'vitest';

import { demoAccount } from '../mocks/db';
import { login } from './auth';
import { ApiError } from './client';
import {
  getPage,
  getSite,
  saveOperations,
  saveSiteOperations,
  VersionConflictError,
} from './pages';
import { createProject, listProjects, publishProject } from './projects';

const logIn = () => login({ email: demoAccount.email, password: demoAccount.password });

describe('site and pages API against the mock', () => {
  it('gives the settings, tokens and pages of a project', async () => {
    await logIn();
    const site = await getSite('demo-blog');
    expect(site.settings).toEqual({ name: 'Моят блог', language: 'bg' });
    expect(site.tokens).toEqual(defaultTokens);
    expect(site.pages).toEqual([{ id: 'blog-home', slug: '', title: 'Блогът на Мария' }]);
  });

  it('loads a page with its version', async () => {
    await logIn();
    const { page, version } = await getPage('demo-blog', 'blog-home');
    expect(page.root.type).toBe('page');
    expect(page.root.children.map((block) => block.id)).toEqual(['hero', 'latest', 'footer']);
    expect(version).toBe(1);
  });

  it('saves operations and returns the next version', async () => {
    await logIn();
    const version = await saveOperations('demo-blog', 'blog-home', 1, [
      { type: 'updateProps', id: 'hero-title', patch: { text: 'Нов блог' } },
    ]);
    expect(version).toBe(2);
    const { page } = await getPage('demo-blog', 'blog-home');
    expect(JSON.stringify(page)).toContain('Нов блог');
  });

  it('refuses operations made on an old version', async () => {
    await logIn();
    await saveOperations('demo-blog', 'blog-home', 1, [{ type: 'remove', id: 'latest' }]);

    const error = await saveOperations('demo-blog', 'blog-home', 1, [
      { type: 'remove', id: 'footer' },
    ]).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(VersionConflictError);
    expect(error).toMatchObject({ currentVersion: 2 });
  });

  it('refuses operations that do not fit the page or break its rules', async () => {
    await logIn();
    await expect(
      saveOperations('demo-blog', 'blog-home', 1, [{ type: 'remove', id: 'missing' }]),
    ).rejects.toMatchObject({ status: 400, code: 'invalid_operations' });

    // A heading cannot go straight into a row of columns.
    const heading = createBlock('heading', { id: 'stray', props: { text: 'x', level: 2 } });
    const error = await saveOperations('demo-blog', 'blog-home', 1, [
      { type: 'insert', parentId: 'latest-row', index: 0, block: heading },
    ]).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'invalid_operations' });
  });
});

describe('site operations (design tokens) against the mock', () => {
  it('gives the site version and saves token changes with the next version', async () => {
    await logIn();
    expect((await getSite('demo-blog')).version).toBe(1);

    const version = await saveSiteOperations('demo-blog', 1, [
      { type: 'updateTokens', patch: { colors: { primary: '#0f5132' } } },
    ]);
    expect(version).toBe(2);
    const site = await getSite('demo-blog');
    expect(site.version).toBe(2);
    expect(site.tokens.colors.primary).toBe('#0f5132');
  });

  it('refuses site operations made on an old version', async () => {
    await logIn();
    await saveSiteOperations('demo-blog', 1, [
      { type: 'updateTokens', patch: { spacing: { unit: 0.3 } } },
    ]);
    const stale = saveSiteOperations('demo-blog', 1, [
      { type: 'updateTokens', patch: { spacing: { unit: 0.2 } } },
    ]);
    await expect(stale).rejects.toBeInstanceOf(VersionConflictError);
    await expect(stale).rejects.toMatchObject({ currentVersion: 2 });
  });

  it('refuses token values the format does not allow', async () => {
    await logIn();
    await expect(
      saveSiteOperations('demo-blog', 1, [
        { type: 'updateTokens', patch: { colors: { text: 'black' } } },
      ]),
    ).rejects.toMatchObject({ status: 400, code: 'invalid_operations' });
    expect((await getSite('demo-blog')).tokens).toEqual(defaultTokens);
  });
});

describe('creating and publishing projects', () => {
  it('creates a project with an empty home page', async () => {
    await logIn();
    const project = await createProject('  Сватбата на Ани  ');

    expect(project.name).toBe('Сватбата на Ани');
    expect(project.publishedAt).toBeNull();
    expect((await listProjects())[0]?.id).toBe(project.id);
    const { page, version } = await getPage(project.id, project.homePageId);
    expect(page.root.children).toEqual([]);
    expect(version).toBe(0);
  });

  it('refuses a project without a name', async () => {
    await logIn();
    await expect(createProject('   ')).rejects.toMatchObject({
      status: 400,
      fields: { name: 'required' },
    });
  });

  it('publishes a project and gives its address', async () => {
    await logIn();
    const result = await publishProject('demo-bakery');
    expect(result.url).toBe('https://demo-bakery.example');
    expect(Date.parse(result.publishedAt)).not.toBeNaN();
  });
});
