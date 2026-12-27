import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { BUCKET, DAY, bucketOf, buildSummary, readSummary, runChecks, services } from './status.js';
import worker from './worker.js';

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

/**
 * D1 as the Worker uses it (prepare, bind, all, first, run, batch) on an in-memory SQLite with the
 * real schema. `queries` lists the SQL of every statement run, so a test can see what a visit
 * costs, and `plans` how SQLite runs each one. Like D1, it never runs ANALYZE, so SQLite plans
 * without statistics as it does there.
 */
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  const queries = [];
  const plans = [];
  const statement = (sql, params = []) => ({
    bind: (...args) => statement(sql, args),
    execute() {
      queries.push(sql);
      const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params);
      plans.push({ sql, steps: plan.map((step) => step.detail) });
      return { results: db.prepare(sql).all(...params) };
    },
    all: async () => statement(sql, params).execute(),
    first: async () => statement(sql, params).execute().results[0] ?? null,
    run: async () => statement(sql, params).execute(),
  });
  return {
    db,
    queries,
    plans,
    prepare: (sql) => statement(sql),
    batch: async (list) => list.map((item) => item.execute()),
  };
}

const T0 = Date.UTC(2026, 11, 3, 12, 0, 0);
const MINUTE = 60 * 1000;

/** The services answer with these statuses: the server's by fetch, the sites Worker by binding. */
function environment(statuses = {}) {
  const answer = (id) => new Response(null, { status: statuses[id] ?? 200 });
  vi.stubGlobal('fetch', async (request) => {
    const url = new URL(request.url);
    if (url.hostname.startsWith('forms.')) return answer('forms');
    return answer(url.pathname === '/api/health' ? 'api' : 'studio');
  });
  return {
    BASE_DOMAIN: 'inkspace.app',
    DB: fakeD1(),
    SITES: { fetch: async () => answer('sites') },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('bucketOf', () => {
  it('gives the start of the half hour a moment is in', () => {
    expect(bucketOf(T0)).toBe(T0);
    expect(bucketOf(T0 + 29 * MINUTE)).toBe(T0);
    expect(bucketOf(T0 + 30 * MINUTE)).toBe(T0 + BUCKET);
  });
});

describe('buildSummary', () => {
  const list = services({ BASE_DOMAIN: 'inkspace.app' });

  it('has no data for a service that has not been checked', () => {
    const summary = buildSummary(list, [], [], T0);
    expect(summary.checkedAt).toBeNull();
    expect(summary.services.map((s) => s.id)).toEqual(['studio', 'api', 'forms', 'sites']);
    for (const s of summary.services) {
      expect(s).toMatchObject({ ok: null, uptimeDay: null, uptimeWeek: null });
      expect(s.bars).toEqual(new Array(48).fill(null));
    }
  });

  it('puts the current half hour in the last bar, and a half hour with a failure down', () => {
    const rows = [
      { service: 'api', start: T0, checks: 6, ok: 6 },
      { service: 'api', start: T0 - BUCKET, checks: 6, ok: 5 },
      // A day and a half ago: in the week's uptime, not in the day's or the bars.
      { service: 'api', start: T0 - 1.5 * DAY, checks: 6, ok: 0 },
    ];
    const latest = [{ service: 'api', ok: 1, code: 200, ms: 40, ts: T0 + MINUTE }];
    const api = buildSummary(list, latest, rows, T0 + 2 * MINUTE).services[1];
    expect(api).toMatchObject({ ok: true, code: 200, ms: 40 });
    expect(api.bars.at(-1)).toBe(1);
    expect(api.bars.at(-2)).toBe(0);
    expect(api.bars.at(-3)).toBeNull();
    expect(api.uptimeDay).toBeCloseTo(11 / 12);
    expect(api.uptimeWeek).toBeCloseTo(11 / 18);
  });
});

describe('runChecks', () => {
  it('adds each check to its half hour, keeps the last one and leaves the summary', async () => {
    const env = environment({ forms: 502 });
    await runChecks(env, T0 + MINUTE);
    await runChecks(env, T0 + 6 * MINUTE);

    expect(
      env.DB.db.prepare('SELECT service, ok, code, ts FROM latest ORDER BY service').all(),
    ).toEqual([
      { service: 'api', ok: 1, code: 200, ts: T0 + 6 * MINUTE },
      { service: 'forms', ok: 0, code: 502, ts: T0 + 6 * MINUTE },
      { service: 'sites', ok: 1, code: 200, ts: T0 + 6 * MINUTE },
      { service: 'studio', ok: 1, code: 200, ts: T0 + 6 * MINUTE },
    ]);
    expect(
      env.DB.db.prepare('SELECT service, start, checks, ok FROM buckets ORDER BY service').all(),
    ).toEqual([
      { service: 'api', start: T0, checks: 2, ok: 2 },
      { service: 'forms', start: T0, checks: 2, ok: 0 },
      { service: 'sites', start: T0, checks: 2, ok: 2 },
      { service: 'studio', start: T0, checks: 2, ok: 2 },
    ]);
    const summary = JSON.parse(env.DB.db.prepare('SELECT json FROM summary').get().json);
    expect(summary.checkedAt).toBe(T0 + 6 * MINUTE);
    const forms = summary.services.find((s) => s.id === 'forms');
    expect(forms).toMatchObject({ ok: false, code: 502, uptimeDay: 0 });
    expect(forms.bars.at(-1)).toBe(0);
    expect(summary.services.find((s) => s.id === 'sites')).toMatchObject({ ok: true, code: 200 });
  });

  it('counts a check that fails because the service cannot be reached', async () => {
    const env = environment();
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('network');
    });
    const summary = await runChecks(env, T0);
    expect(summary.services.find((s) => s.id === 'studio')).toMatchObject({ ok: false, code: 0 });
  });

  it('starts a new half hour, and forgets half hours after 8 days', async () => {
    const env = environment();
    await runChecks(env, T0);
    await runChecks(env, T0 + BUCKET);
    expect(env.DB.db.prepare('SELECT COUNT(*) AS n FROM buckets').get().n).toBe(8);
    await runChecks(env, T0 + 9 * DAY);
    expect(env.DB.db.prepare('SELECT DISTINCT start FROM buckets').all()).toEqual([
      { start: bucketOf(T0 + 9 * DAY) },
    ]);
  });

  it('never scans a table: every row it reads is looked up by an index', async () => {
    const env = environment({ api: 500 });
    // A week of checks, so a scan would have rows to read.
    for (let ts = T0; ts < T0 + 7 * DAY; ts += 5 * MINUTE) await runChecks(env, ts);
    env.DB.plans.length = 0;
    await runChecks(env, T0 + 7 * DAY);
    await worker.fetch(new Request('https://status.inkspace.app/'), env);

    const scans = env.DB.plans.flatMap(({ sql, steps }) =>
      steps
        .filter((step) => step.startsWith('SCAN') && !/^SCAN (latest|CONSTANT ROW)/.test(step))
        .map((step) => `${step} in ${sql}`),
    );
    expect(scans).toEqual([]);
    // The half hours of the last week, and no more.
    expect(env.DB.db.prepare('SELECT COUNT(*) AS n FROM buckets').get().n).toBeLessThanOrEqual(
      4 * 8 * 48 + 4,
    );
  });

  it('reads half-hour totals to make the summary, never the checks in bulk', async () => {
    const env = environment();
    await runChecks(env, T0);
    const reads = env.DB.queries.filter((sql) => sql.startsWith('SELECT'));
    expect(reads).toHaveLength(2);
    expect(reads[1]).toContain('FROM buckets');
  });
});

describe('the schema', () => {
  it('drops the old table of all checks, keeps the totals and can run again', () => {
    const db = new DatabaseSync(':memory:');
    // The database as it was until December 2026.
    db.exec(`CREATE TABLE checks (ts INTEGER, service TEXT, ok INTEGER, code INTEGER, ms INTEGER);
      CREATE TABLE buckets (service TEXT NOT NULL, start INTEGER NOT NULL,
        checks INTEGER NOT NULL, ok INTEGER NOT NULL, PRIMARY KEY (service, start));
      INSERT INTO checks VALUES (${T0}, 'api', 1, 200, 40);
      INSERT INTO buckets VALUES ('api', ${T0}, 6, 6);`);
    db.exec(schema);
    db.exec(schema);
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((row) => row.name);
    expect(tables).toEqual(['buckets', 'latest', 'summary']);
    expect(db.prepare('SELECT service, start, checks, ok FROM buckets').all()).toEqual([
      { service: 'api', start: T0, checks: 6, ok: 6 },
    ]);
  });
});

describe('the page', () => {
  const visit = (env, path = '/') =>
    worker.fetch(new Request(`https://status.inkspace.app${path}`), env);

  it('reads one row of D1 a visit, however many checks are kept', async () => {
    const env = environment();
    for (let i = 0; i < 12; i += 1) await runChecks(env, T0 + i * 5 * MINUTE);
    env.DB.queries.length = 0;

    const response = await visit(env);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Всичко работи');
    expect(env.DB.queries).toEqual(['SELECT json FROM summary WHERE id = 1']);
  });

  it('gives the same as JSON', async () => {
    const env = environment();
    const checked = await runChecks(env, T0);
    const response = await visit(env, '/api/status');
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(await response.json()).toEqual(checked);
  });

  it('says there are no checks yet before the first one', async () => {
    const env = environment();
    expect(await readSummary(env)).toMatchObject({ checkedAt: null });
    expect(await (await visit(env)).text()).toContain('Още няма проверки');
  });

  it('still answers, and says so, when D1 cannot be read', async () => {
    const env = environment();
    env.DB.prepare = () => {
      throw new Error('D1_ERROR: rows read limit');
    };
    const page = await visit(env);
    expect(page.status).toBe(503);
    expect(await page.text()).toContain('Данните за състоянието временно не са достъпни');
    const json = await visit(env, '/api/status');
    expect(json.status).toBe(503);
    expect(await json.json()).toMatchObject({ unavailable: true });
  });

  it('answers 404 elsewhere and 405 to anything but GET and HEAD, without reading D1', async () => {
    const env = environment();
    expect((await visit(env, '/nothing')).status).toBe(404);
    const post = await worker.fetch(
      new Request('https://status.inkspace.app/', { method: 'POST' }),
      env,
    );
    expect(post.status).toBe(405);
    expect(env.DB.queries).toEqual([]);
  });
});
