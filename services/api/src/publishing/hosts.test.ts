import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

import { customDomains, projects } from '../db/schema.js';
import { createProject, registerUser, useTestApp } from '../test/helpers.js';
import { subdomainPublisher } from './publish.js';
import {
  activeOwnDomains,
  hostnameOf,
  ownDomainLookup,
  ownDomainTarget,
  tlsAllowed,
} from './hosts.js';

describe('own domain hosts', () => {
  const domains = new Map([['pekarna.bg', 'pekarna']]);

  it('reads a Host header without port, trailing dot and capitals', () => {
    expect(hostnameOf(' WWW.Pekarna.BG.:443 ')).toBe('www.pekarna.bg');
  });

  it('shows the site at www and moves the bare domain to www', () => {
    expect(ownDomainTarget('www.pekarna.bg', domains)).toEqual({ site: 'pekarna' });
    expect(ownDomainTarget('Pekarna.bg:443', domains)).toEqual({
      redirect: 'https://www.pekarna.bg',
    });
    expect(ownDomainTarget('www.drug.bg', domains)).toBeNull();
    expect(ownDomainTarget('studio.example.bg', domains)).toBeNull();
    expect(ownDomainTarget('www.www.pekarna.bg', domains)).toBeNull();
  });

  it('reads the active domains again only when the list is old, and after a failure', async () => {
    let time = 0;
    const load = vi
      .fn<() => Promise<Map<string, string>>>()
      .mockRejectedValueOnce(new Error('database down'))
      .mockResolvedValue(domains);
    const lookup = ownDomainLookup(load, 1000, () => time);
    await expect(lookup('www.pekarna.bg')).rejects.toThrow('database down');
    expect(await lookup('www.pekarna.bg')).toEqual({ site: 'pekarna' });
    time = 999;
    await lookup('pekarna.bg');
    expect(load).toHaveBeenCalledTimes(2);
    time = 2000;
    await lookup('pekarna.bg');
    expect(load).toHaveBeenCalledTimes(3);
  });
});

describe('own domains and certificates on the server', () => {
  const root = mkdtempSync(join(tmpdir(), 'ssb-hosts-'));
  mkdirSync(join(root, 'pekarna'), { recursive: true });
  writeFileSync(join(root, 'pekarna', 'index.html'), '<h1>Пекарна</h1>');
  const sites = { root, baseDomain: 'sites.example.bg', scheme: 'https' as const };
  const context = useTestApp({
    publishing: {
      publisher: subdomainPublisher(sites),
      serve: sites,
      runtimeUrl: 'https://forms.example.bg',
    },
    studioUrl: 'https://studio.example.bg',
    // Every request reads the domains again, so a domain added in a test is seen at once.
    ownDomainsMaxAgeMs: 0,
  });

  /** A project published as `pekarna`, with `pekarna.bg` in the given state. */
  async function siteWithDomain(status: 'pending' | 'active' | null) {
    const owner = await registerUser(context.app);
    const project = await createProject(context.app, owner, 'Пекарна');
    await context.db
      .update(projects)
      .set({ siteName: 'pekarna' })
      .where(eq(projects.id, project.id));
    if (status) {
      await context.db
        .insert(customDomains)
        .values({ projectId: project.id, name: 'pekarna.bg', token: 't', status });
    }
    return project;
  }

  const allowed = (domain: string) =>
    context.app.inject({
      method: 'GET',
      url: `/internal/tls-allowed?domain=${encodeURIComponent(domain)}`,
    });

  it('knows only active domains of published sites', async () => {
    await siteWithDomain('active');
    expect(await activeOwnDomains(context.db)).toEqual(new Map([['pekarna.bg', 'pekarna']]));
    await context.db.update(customDomains).set({ status: 'pending' });
    expect(await activeOwnDomains(context.db)).toEqual(new Map());
  });

  it('allows certificates for published subdomains and active own domains only', async () => {
    await siteWithDomain('active');
    for (const domain of ['pekarna.sites.example.bg', 'pekarna.bg', 'www.pekarna.bg']) {
      expect(await tlsAllowed(context.db, domain, 'sites.example.bg'), domain).toBe(true);
      expect((await allowed(domain)).statusCode, domain).toBe(200);
    }
    for (const domain of ['drug.sites.example.bg', 'drug.bg', 'www.drug.bg', 'example.com']) {
      expect(await tlsAllowed(context.db, domain, 'sites.example.bg'), domain).toBe(false);
      expect((await allowed(domain)).statusCode, domain).toBe(404);
    }
  });

  it("allows certificates for the studio's and the runtime's own names", async () => {
    for (const domain of ['studio.example.bg', 'forms.example.bg', 'STUDIO.example.bg']) {
      expect((await allowed(domain)).statusCode, domain).toBe(200);
    }
    expect(
      await tlsAllowed(context.db, 'studio.example.bg', 'sites.example.bg', ['studio.example.bg']),
    ).toBe(true);
    expect((await allowed('evil.example.bg')).statusCode).toBe(404);
  });

  it('refuses certificates for a domain that is still pending', async () => {
    await siteWithDomain('pending');
    expect(await tlsAllowed(context.db, 'www.pekarna.bg', 'sites.example.bg')).toBe(false);
    expect(await tlsAllowed(context.db, 'pekarna.sites.example.bg', 'sites.example.bg')).toBe(true);
  });

  it('serves an active own domain from the API and leaves the API under its own hosts', async () => {
    await siteWithDomain('active');
    const page = await context.app.inject({ url: '/', headers: { host: 'www.pekarna.bg' } });
    expect(page.body).toBe('<h1>Пекарна</h1>');
    const bare = await context.app.inject({ url: '/', headers: { host: 'pekarna.bg' } });
    expect(bare.headers.location).toBe('https://www.pekarna.bg/');
    const health = await context.app.inject({
      url: '/api/health',
      headers: { host: 'studio.example.bg' },
    });
    expect(health.statusCode).toBe(200);
  });

  it('is not part of the public API document', async () => {
    const document = await context.app.inject({ url: '/api/openapi.json' });
    expect(document.body).not.toContain('tls-allowed');
  });
});
