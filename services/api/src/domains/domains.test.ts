import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { projects } from '../db/schema.js';
import { addProjectMember } from '../projects/members.js';
import { subdomainPublisher } from '../publishing/publish.js';
import { databaseSiteDirectory } from '../runtime/sites.js';
import {
  createProject,
  registerUser,
  type TestProject,
  type TestUser,
  useTestApp,
} from '../test/helpers.js';
import {
  cnameTargetOf,
  domainRecords,
  type DomainDns,
  normalizeDomainName,
  sitesDomainOf,
} from './domains.js';

describe('own domain names', () => {
  const normal = (text: string) => normalizeDomainName(text, 'sites.example.bg');

  it('keeps a domain as people type it in lower case, without www and the rest of an address', () => {
    expect(normal(' Pekarna.BG ')).toBe('pekarna.bg');
    expect(normal('https://www.pekarna.bg/za-nas?x=1#y')).toBe('pekarna.bg');
    expect(normal('pekarna.bg.')).toBe('pekarna.bg');
    expect(normal('shop.pekarna.com.bg')).toBe('shop.pekarna.com.bg');
    // Cyrillic names are kept in their ASCII form, as DNS knows them.
    expect(normal('www.Пекарна.бг')).toBe(new URL('https://пекарна.бг').hostname);
    expect(normal('www.Пекарна.бг')).toMatch(/^xn--[a-z0-9-]+\.xn--[a-z0-9-]+$/);
  });

  it('refuses what is not a domain, this computer, and our own sites', () => {
    for (const text of [
      '',
      'pekarna',
      'pekarna.bg:8080',
      'ana@pekarna.bg',
      'pek arna.bg',
      '-pekarna.bg',
      'pekarna.b',
      '203.0.113.10',
      'localhost',
      'shop.localhost',
      'sites.example.bg',
      'pekarna.sites.example.bg',
      `${'a'.repeat(64)}.bg`,
    ]) {
      expect(() => normal(text), text).toThrow('Not a domain name');
    }
  });

  it('lists the records to add: A only when the server has a fixed address', () => {
    expect(domainRecords('abc', 'pekarna.sites.example.bg', '203.0.113.10')).toEqual([
      { type: 'A', name: '@', value: '203.0.113.10' },
      { type: 'CNAME', name: 'www', value: 'pekarna.sites.example.bg' },
      { type: 'TXT', name: '_ssb', value: 'ssb-verify=abc' },
    ]);
    expect(domainRecords('abc', 'pekarna.sites.example.bg', null).map((r) => r.type)).toEqual([
      'CNAME',
      'TXT',
    ]);
    expect(sitesDomainOf({ urlOf: (name) => `https://${name}.sites.example.bg/` })).toBe(
      'sites.example.bg',
    );
  });
});

/** DNS answers the tests set; nothing is looked up on the internet. */
function standInDns() {
  const answers = {
    txt: new Map<string, string[]>(),
    cname: new Map<string, string[]>(),
    ipv4: new Map<string, string[]>(),
  };
  const dns: DomainDns = {
    txt: async (name) => answers.txt.get(name) ?? [],
    cname: async (name) => answers.cname.get(name) ?? [],
    ipv4: async (name) => answers.ipv4.get(name) ?? [],
  };
  return { dns, answers };
}

describe('own domains', () => {
  const { dns, answers } = standInDns();
  const root = mkdtempSync(join(tmpdir(), 'ssb-domains-'));
  const context = useTestApp({
    dns,
    publishing: {
      publisher: subdomainPublisher({ root, baseDomain: 'localhost:3000', scheme: 'http' }),
      runtimeUrl: 'http://127.0.0.1:3002',
      ipv4: '203.0.113.10',
    },
  });

  beforeEach(() => {
    for (const map of Object.values(answers)) map.clear();
  });

  async function site(name = 'Пекарна') {
    const owner = await registerUser(context.app);
    const editor = await registerUser(context.app);
    const viewer = await registerUser(context.app);
    const project = await createProject(context.app, owner, name);
    await addProjectMember(context.db, project.id, editor.id, 'editor');
    await addProjectMember(context.db, project.id, viewer.id, 'viewer');
    return { owner, editor, viewer, project, base: `/api/projects/${project.id}/domain` };
  }

  const call = (
    user: TestUser,
    method: 'GET' | 'PUT' | 'POST' | 'DELETE',
    url: string,
    payload?: object,
  ) => context.app.inject({ method, url, cookies: user.cookies, payload });

  const setUp = async (owner: TestUser, project: TestProject, name: string) => {
    const response = await call(owner, 'PUT', `/api/projects/${project.id}/domain`, { name });
    expect(response.statusCode).toBe(200);
    return response.json();
  };

  const check = (user: TestUser, project: TestProject) =>
    call(user, 'POST', `/api/projects/${project.id}/domain/check`);

  /** Puts the records of a domain in the stand-in DNS, as its owner would. */
  function addRecords(
    state: { custom: { name: string; records: { type: string; name: string; value: string }[] } },
    only?: string[],
  ) {
    for (const record of state.custom.records) {
      if (only && !only.includes(record.type)) continue;
      const host = record.name === '@' ? state.custom.name : `${record.name}.${state.custom.name}`;
      const kind = record.type === 'A' ? 'ipv4' : record.type === 'CNAME' ? 'cname' : 'txt';
      answers[kind].set(host, [record.value]);
    }
  }

  it("shows the site's address; a new domain gets its records and the site its subdomain", async () => {
    const { owner, project, base } = await site();
    expect((await call(owner, 'GET', base)).json()).toEqual({
      address: 'http://pekarna.localhost:3000/',
      custom: null,
    });
    const state = await setUp(owner, project, 'https://WWW.Pekarna.BG/');
    expect(state).toEqual({
      address: 'http://pekarna.localhost:3000/',
      custom: {
        name: 'pekarna.bg',
        status: 'pending',
        records: [
          { type: 'A', name: '@', value: '203.0.113.10' },
          { type: 'CNAME', name: 'www', value: 'pekarna.localhost' },
          { type: 'TXT', name: '_ssb', value: expect.stringMatching(/^ssb-verify=[0-9a-f]{32}$/) },
        ],
      },
    });
    const [row] = await context.db
      .select({ siteName: projects.siteName })
      .from(projects)
      .where(eq(projects.id, project.id));
    expect(row?.siteName).toBe('pekarna');
    // The same domain again keeps its records; another one gets new ones.
    expect(await setUp(owner, project, 'pekarna.bg')).toEqual(state);
    const other = await setUp(owner, project, 'pekarna.eu');
    expect(other.custom.records[2].value).not.toBe(state.custom.records[2].value);
  });

  it('is active once the TXT record and the www CNAME (or the A record) are found', async () => {
    const { owner, editor, project, base } = await site();
    const state = await setUp(owner, project, 'pekarna.bg');
    expect((await check(editor, project)).json().custom.status).toBe('pending');
    addRecords(state, ['TXT']);
    expect((await check(editor, project)).json().custom.status).toBe('pending');
    addRecords(state, ['CNAME']);
    expect((await check(editor, project)).json().custom.status).toBe('active');
    expect((await call(owner, 'GET', base)).json().custom.status).toBe('active');
    // Records taken away: pending again.
    answers.txt.clear();
    expect((await check(editor, project)).json().custom.status).toBe('pending');
    // The A record is enough instead of the CNAME.
    answers.cname.clear();
    addRecords(state, ['TXT', 'A']);
    expect((await check(owner, project)).json().custom.status).toBe('active');

    const removed = await call(owner, 'DELETE', base);
    expect(removed.json()).toEqual({ address: 'http://pekarna.localhost:3000/', custom: null });
    expect((await check(owner, project)).json().custom).toBeNull();
  });

  it('an active domain: forms are taken from it, and the pages use its address', async () => {
    const { owner, project } = await site();
    const published = await call(owner, 'POST', `/api/projects/${project.id}/publish`);
    expect(published.statusCode).toBe(200);
    const sites = databaseSiteDirectory(context.db);
    expect((await sites.findById(project.id))?.origins).toEqual(['http://pekarna.localhost:3000']);

    addRecords(await setUp(owner, project, 'pekarna.bg'));
    expect((await check(owner, project)).json().custom.status).toBe('active');
    expect((await sites.findById(project.id))?.origins).toEqual([
      'http://pekarna.localhost:3000',
      'https://pekarna.bg',
      'https://www.pekarna.bg',
    ]);
    await call(owner, 'POST', `/api/projects/${project.id}/publish`);
    const sitemap = readFileSync(join(root, 'pekarna', 'sitemap.xml'), 'utf8');
    expect(sitemap).toContain('<loc>https://www.pekarna.bg/</loc>');
  });

  it('one site at a time has a domain active', async () => {
    const first = await site('Пекарна');
    const second = await site('Друга пекарна');
    const firstState = await setUp(first.owner, first.project, 'pekarna.bg');
    const secondState = await setUp(second.owner, second.project, 'pekarna.bg');
    addRecords(firstState);
    expect((await check(first.owner, first.project)).json().custom.status).toBe('active');
    // Even with its own TXT record, the second site cannot take the domain over.
    addRecords(secondState, ['TXT']);
    answers.txt.set('_ssb.pekarna.bg', [
      firstState.custom.records[2].value,
      secondState.custom.records[2].value,
    ]);
    const taken = await check(second.owner, second.project);
    expect(taken.statusCode).toBe(409);
    expect(taken.json()).toMatchObject({ code: 'domain_taken' });
    const again = await call(second.owner, 'PUT', second.base, { name: 'www.pekarna.bg' });
    expect(again.json()).toMatchObject({ code: 'domain_taken' });
  });

  it('team roles: everybody reads, editors check, the owner sets and removes', async () => {
    const { owner, editor, viewer, project, base } = await site();
    await setUp(owner, project, 'pekarna.bg');
    expect((await call(viewer, 'GET', base)).statusCode).toBe(200);
    expect((await check(viewer, project)).statusCode).toBe(403);
    expect((await check(editor, project)).statusCode).toBe(200);
    expect((await call(editor, 'PUT', base, { name: 'x.bg' })).statusCode).toBe(403);
    expect((await call(editor, 'DELETE', base)).statusCode).toBe(403);
    const stranger = await registerUser(context.app);
    expect((await call(stranger, 'GET', base)).statusCode).toBe(404);
    const invalid = await call(owner, 'PUT', base, { name: 'pekarna' });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toMatchObject({ fields: { name: 'invalid' } });
  });
});

describe('own domains when our subdomains are served elsewhere', () => {
  const { dns, answers } = standInDns();
  const root = mkdtempSync(join(tmpdir(), 'ssb-domains-target-'));
  const publisher = subdomainPublisher({ root, baseDomain: 'sites.example.bg' });
  const context = useTestApp({
    dns,
    publishing: {
      publisher,
      runtimeUrl: 'http://127.0.0.1:3002',
      cnameTarget: 'domains.example.bg',
    },
  });

  it('points the www CNAME at the target, not at the subdomain', () => {
    expect(cnameTargetOf({ cnameTarget: 'domains.example.bg' }, publisher, 'pekarna')).toBe(
      'domains.example.bg',
    );
    expect(cnameTargetOf({ cnameTarget: null }, publisher, 'pekarna')).toBe(
      'pekarna.sites.example.bg',
    );
  });

  it('shows the target and is active only when the CNAME leads there', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    const call = (method: 'PUT' | 'POST', path: string, payload?: object) =>
      context.app.inject({
        method,
        url: `/api/projects/${project.id}/domain${path}`,
        cookies: owner.cookies,
        payload,
      });
    const state = (await call('PUT', '', { name: 'pekarna.bg' })).json();
    expect(state.custom.records).toEqual([
      { type: 'CNAME', name: 'www', value: 'domains.example.bg' },
      { type: 'TXT', name: '_ssb', value: expect.stringMatching(/^ssb-verify=/) },
    ]);
    answers.txt.set('_ssb.pekarna.bg', [state.custom.records[1].value]);
    // The subdomain leads to the proxy, which does not serve own domains.
    answers.cname.set('www.pekarna.bg', ['pekarna.sites.example.bg']);
    expect((await call('POST', '/check')).json().custom.status).toBe('pending');
    answers.cname.set('www.pekarna.bg', ['domains.example.bg.']);
    expect((await call('POST', '/check')).json().custom.status).toBe('active');
  });
});

describe('own domains without publishing', () => {
  const context = useTestApp();

  it('answers 503, like publishing', async () => {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    const response = await context.app.inject({
      method: 'GET',
      url: `/api/projects/${project.id}/domain`,
      cookies: owner.cookies,
    });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({ code: 'publishing_unavailable' });
  });
});
