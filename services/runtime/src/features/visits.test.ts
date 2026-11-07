import { describe, expect, it } from 'vitest';

import { dispatch } from '../modules/dispatch.js';
import { createModuleRegistry } from '../modules/registry.js';
import { memoryModuleStore } from '../modules/store.js';
import { buildRuntime } from '../server/server.js';
import { createRateLimiter } from '../server/rate-limit.js';
import { createSiteKey, memorySiteDirectory } from '../server/sites.js';
import { fakeTurnstile } from '../server/turnstile.js';
import { isRobot, visitBeaconScript, visitsModule } from './visits.js';

const browser =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

function setup() {
  const store = memoryModuleStore();
  const registry = createModuleRegistry([visitsModule()]);
  const site = { siteId: 'site-1', modules: { visits: { enabled: true, settings: {} } } };
  const hit = (body: unknown, userAgent: string | undefined = browser) =>
    dispatch(registry, store, site, {
      moduleId: 'visits',
      method: 'POST',
      path: '/hit',
      body,
      headers: { 'user-agent': userAgent },
    });
  const hits = () => store.forModule('site-1', 'visits').list('hits');
  return { hit, hits };
}

describe('visits module', () => {
  it('keeps only the path of an opened page', async () => {
    const { hit, hits } = setup();
    expect(await hit({ path: '/za-nas/' })).toEqual({ status: 204, body: null });
    const [kept] = await hits();
    expect(kept?.data).toEqual({ path: '/za-nas/' });
  });

  it('does not count robots or requests without a browser', async () => {
    const { hit, hits } = setup();
    await hit({ path: '/' }, 'Googlebot/2.1 (+http://www.google.com/bot.html)');
    await hit({ path: '/' }, 'facebookexternalhit/1.1');
    await hit({ path: '/' }, '');
    expect(await hits()).toEqual([]);
  });

  it('refuses anything that is not a path of the site', async () => {
    const { hit, hits } = setup();
    for (const path of [
      'https://evil.example/',
      'za-nas',
      '/?q=1',
      '/a b',
      '/' + 'x'.repeat(300),
    ]) {
      expect((await hit({ path })).status).toBe(400);
    }
    expect((await hit({})).status).toBe(400);
    expect(await hits()).toEqual([]);
  });
});

describe('isRobot', () => {
  it('tells programs from browsers by their User-Agent', () => {
    expect(isRobot(browser)).toBe(false);
    expect(isRobot('Mozilla/5.0 (compatible; bingbot/2.0)')).toBe(true);
    expect(isRobot('Mozilla/5.0 HeadlessChrome/140.0')).toBe(true);
    expect(isRobot(undefined)).toBe(true);
    expect(isRobot('')).toBe(true);
  });
});

describe('visitBeaconScript', () => {
  it('sends the path to the endpoint, and no text can close the script early', () => {
    const script = visitBeaconScript('https://r.example/sites/k/m/visits/hit');
    expect(script).toMatch(/^<script>\n/);
    expect(script).toContain('var url = "https://r.example/sites/k/m/visits/hit";');
    expect(script).toContain('JSON.stringify({ path: location.pathname })');
    expect(script).toContain('navigator.sendBeacon(url, body)');
    expect(visitBeaconScript('https://r.example/</script><b>')).not.toContain('</script><b>');
  });
});

describe('a page opened on a published site', () => {
  it('reaches the runtime as text, like navigator.sendBeacon sends it', async () => {
    const key = createSiteKey();
    const store = memoryModuleStore();
    const app = await buildRuntime({
      registry: createModuleRegistry([visitsModule()]),
      store,
      sites: memorySiteDirectory([
        {
          siteId: 'site-1',
          key,
          origins: ['https://pekarna.example.bg'],
          turnstile: false,
          modules: { visits: { enabled: true, settings: {} } },
        },
      ]),
      turnstile: fakeTurnstile(),
      rateLimit: createRateLimiter({ limit: 100, windowMs: 60_000 }),
      manageToken: 'test-manage-token',
      logger: false,
    });
    try {
      const send = (payload: string) =>
        app.inject({
          method: 'POST',
          url: `/sites/${key}/m/visits/hit`,
          headers: {
            origin: 'https://pekarna.example.bg',
            'content-type': 'text/plain;charset=UTF-8',
            'user-agent': browser,
          },
          payload,
        });
      const answer = await send(JSON.stringify({ path: '/menu/' }));
      expect(answer.statusCode).toBe(204);
      expect(answer.headers['access-control-allow-origin']).toBe('https://pekarna.example.bg');
      expect((await send('not json')).statusCode).toBe(400);
      const kept = await store.forModule('site-1', 'visits').list('hits');
      expect(kept.map((record) => record.data)).toEqual([{ path: '/menu/' }]);
    } finally {
      await app.close();
    }
  });
});
