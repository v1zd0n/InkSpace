import { newBlock } from '@ssb/blocks';
import { describe, expect, it } from 'vitest';

import { demoAccount, demoUserId } from '../mocks/db';
import { mockDb } from '../test/server';
import { login } from './auth';
import {
  cancelInvitation,
  changeRole,
  checkDomain,
  createApiKey,
  createWebhook,
  deleteApiKey,
  deleteWebhook,
  getAnalytics,
  getDomain,
  getTeam,
  invite,
  listForms,
  listModules,
  listPublications,
  listSubmissions,
  removeDomain,
  removeMember,
  restorePublication,
  savePageSeo,
  setDomain,
  setModule,
  unpublishProject,
} from './manage';
import { getPage, saveOperations, VersionConflictError } from './pages';
import { publishProject } from './projects';

const loginDemo = () => login({ email: demoAccount.email, password: demoAccount.password });

describe('management API against the mock', () => {
  it('lists the forms of the site with their messages', async () => {
    await loginDemo();
    expect(await listForms('demo-blog')).toEqual({ recipient: null, items: [] });

    // A contact form on the home page becomes a form with a few sample messages.
    const home = await getPage('demo-blog', 'blog-home');
    await saveOperations('demo-blog', 'blog-home', home.version, [
      {
        type: 'insert',
        parentId: 'latest',
        index: 0,
        block: newBlock('contact-form', { id: 'mail-form' }),
      },
    ]);
    const forms = await listForms('demo-blog');
    expect(forms.items).toEqual([
      { id: 'mail-form', pageId: 'blog-home', pageTitle: 'Блогът на Мария', submissions: 3 },
    ]);
    const messages = await listSubmissions('demo-blog', 'mail-form');
    expect(messages).toHaveLength(3);
    expect(messages[0]!.receivedAt > messages[2]!.receivedAt).toBe(true);
    await expect(listSubmissions('demo-blog', 'missing')).rejects.toMatchObject({ status: 404 });
  });

  it('keeps the publications and puts an earlier one online again', async () => {
    await loginDemo();
    expect((await listPublications('demo-blog')).map((item) => [item.id, item.current])).toEqual([
      ['pub-3', true],
      ['pub-2', false],
      ['pub-1', false],
    ]);
    await restorePublication('demo-blog', 'pub-1');
    expect((await listPublications('demo-blog')).find((item) => item.current)?.id).toBe('pub-1');
    await publishProject('demo-blog');
    const after = await listPublications('demo-blog');
    expect(after).toHaveLength(4);
    expect(after[0]!.current).toBe(true);
  });

  it('takes the site offline and keeps its publications to bring back', async () => {
    await loginDemo();
    await unpublishProject('demo-blog');
    const items = await listPublications('demo-blog');
    expect(items).toHaveLength(3);
    expect(items.some((item) => item.current)).toBe(false);
    expect(mockDb.findProject(demoUserId, 'demo-blog')).toMatchObject({ url: null });
    await expect(unpublishProject('demo-blog')).rejects.toMatchObject({
      status: 409,
      code: 'not_published',
    });
    await restorePublication('demo-blog', 'pub-3');
    expect((await listPublications('demo-blog')).find((item) => item.current)?.id).toBe('pub-3');
  });

  it('saves the search texts of a page with a version check', async () => {
    await loginDemo();
    const { version } = await getPage('demo-blog', 'blog-home');
    const next = await savePageSeo('demo-blog', 'blog-home', version, {
      title: 'Блогът на Мария',
      description: 'Истории от музеите на Пловдив.',
    });
    expect(next).toBe(version + 1);
    expect((await getPage('demo-blog', 'blog-home')).page.seo.title).toBe('Блогът на Мария');
    await expect(savePageSeo('demo-blog', 'blog-home', version, {})).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    await expect(
      savePageSeo('demo-blog', 'blog-home', next, { title: 'x'.repeat(80) }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('walks through setting up an own domain', async () => {
    await loginDemo();
    expect(await getDomain('demo-blog')).toEqual({
      address: 'https://demo-blog.sites.example',
      custom: null,
    });
    const pending = await setDomain('demo-blog', 'https://www.Maria-Blog.bg/');
    expect(pending.custom).toMatchObject({ name: 'www.maria-blog.bg', status: 'pending' });
    expect(pending.custom?.records.map((record) => record.type)).toEqual(['A', 'CNAME', 'TXT']);
    expect((await checkDomain('demo-blog')).custom?.status).toBe('pending');
    expect((await checkDomain('demo-blog')).custom?.status).toBe('active');
    expect((await removeDomain('demo-blog')).custom).toBeNull();
    await expect(setDomain('demo-blog', 'not a domain')).rejects.toMatchObject({ status: 400 });
  });

  it('counts visits only for published sites', async () => {
    await loginDemo();
    const visits = await getAnalytics('demo-blog', 7);
    expect(visits.days).toHaveLength(7);
    expect(visits.total).toBe(visits.days.reduce((sum, day) => sum + day.visits, 0));
    expect(visits.pages.reduce((sum, page) => sum + page.visits, 0)).toBe(visits.total);
    expect(await getAnalytics('demo-bakery')).toEqual({ total: 0, days: [], pages: [] });
  });

  it('manages the team: invitations, roles and removing people', async () => {
    await loginDemo();
    const team = await getTeam('demo-blog');
    expect(team.members.map((member) => [member.name, member.role, member.you])).toEqual([
      ['Демо потребител', 'owner', true],
      ['Иван Петров', 'editor', false],
    ]);
    const invited = await invite('demo-blog', 'elena@primer.bg', 'viewer');
    expect(invited.invitations).toEqual([
      { id: expect.any(String), email: 'elena@primer.bg', role: 'viewer' },
    ]);
    expect((await cancelInvitation('demo-blog', invited.invitations[0]!.id)).invitations).toEqual(
      [],
    );
    expect((await changeRole('demo-blog', 'user-ivan', 'viewer')).members[1]!.role).toBe('viewer');
    expect((await removeMember('demo-blog', 'user-ivan')).members).toHaveLength(1);
    await expect(invite('demo-blog', 'не', 'editor')).rejects.toMatchObject({ status: 400 });
  });

  it('shows a new API key once and keeps only its end', async () => {
    await loginDemo();
    const created = await createApiKey('demo-blog', 'Мобилно приложение');
    expect(created.key).toMatch(/^ssb_[a-f0-9]{32}$/);
    expect(created.items[0]).toMatchObject({
      name: 'Мобилно приложение',
      preview: `…${created.key.slice(-4)}`,
    });
    expect(await deleteApiKey('demo-blog', created.items[0]!.id)).toEqual([]);
  });

  it('adds and deletes webhooks, and turns modules on and off', async () => {
    await loginDemo();
    const hooks = await createWebhook('demo-blog', 'https://example.com/hook', ['published']);
    expect(hooks[0]).toMatchObject({ url: 'https://example.com/hook', events: ['published'] });
    expect(await deleteWebhook('demo-blog', hooks[0]!.id)).toEqual([]);
    await expect(
      createWebhook('demo-blog', 'http://example.com', ['published']),
    ).rejects.toMatchObject({
      status: 400,
    });
    expect((await listModules('demo-blog')).every((module) => !module.enabled)).toBe(true);
    const modules = await setModule('demo-blog', 'events', true);
    expect(modules.find((module) => module.id === 'events')?.enabled).toBe(true);
    expect(mockDb.listModules('user-demo', 'demo-blog')?.items[0]?.enabled).toBe(true);
  });
});
