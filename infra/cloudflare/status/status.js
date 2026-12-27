// The data of the status page (worker.js): the last check of each service, the half-hour totals
// and the summary a visit shows. D1 counts every row a query reads, index rows too (5 million a
// day on the free plan), so no query here may read more than it needs:
//   - a check adds itself to its half hour's totals (one row) and replaces its service's last
//     check (one row), instead of counting the half hour again from a table of all checks;
//   - making the summary reads the half-hour totals of the last week (at most 4 × 336 rows);
//   - a visit reads one row, the summary.
// status.test.js fails when a query scans a table instead of looking rows up by an index.

export const DAY = 24 * 60 * 60 * 1000;
/** A bar of the page: half an hour. */
export const BUCKET = 30 * 60 * 1000;
/** The bars of the last day. */
export const BARS = 48;

export function services(env) {
  const base = env.BASE_DOMAIN;
  return [
    { id: 'studio', name: 'Студиото', url: `https://${base}/` },
    { id: 'api', name: 'API', url: `https://${base}/api/health` },
    { id: 'forms', name: 'Формите и посещенията', url: `https://forms.${base}/health` },
    {
      id: 'sites',
      name: 'Публикуваните сайтове',
      binding: 'SITES',
      url: 'https://inkspace-sites.workers.dev/health',
    },
  ];
}

/** The start of the half hour a moment is in. */
export function bucketOf(ts) {
  return Math.floor(ts / BUCKET) * BUCKET;
}

async function check(env, service) {
  const started = Date.now();
  try {
    const request = new Request(service.url, {
      headers: { 'user-agent': 'InkSpace-Status/1' },
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
    const response = service.binding
      ? await env[service.binding].fetch(request)
      : await fetch(request);
    await response.body?.cancel();
    return {
      ok: response.status >= 200 && response.status < 400,
      code: response.status,
      ms: Date.now() - started,
    };
  } catch {
    return { ok: false, code: 0, ms: Date.now() - started };
  }
}

/** The share of passed checks in some half hours, or null when there were none. */
function uptime(rows) {
  const checks = rows.reduce((sum, row) => sum + row.checks, 0);
  return checks ? rows.reduce((sum, row) => sum + row.ok, 0) / checks : null;
}

/**
 * What the page shows, from the last check of each service and the half-hour totals of the last
 * week: the last day is the 48 half hours up to the one `now` is in, each bar up when every
 * check in it passed.
 */
export function buildSummary(list, latestRows, bucketRows, now) {
  const firstBar = bucketOf(now) - (BARS - 1) * BUCKET;
  const latest = Object.fromEntries(latestRows.map((row) => [row.service, row]));
  return {
    checkedAt: latestRows[0]?.ts ?? null,
    services: list.map((s) => {
      const week = bucketRows.filter((row) => row.service === s.id);
      const day = week.filter((row) => row.start >= firstBar);
      const bars = new Array(BARS).fill(null);
      for (const row of day) bars[(row.start - firstBar) / BUCKET] = row.ok === row.checks ? 1 : 0;
      const last = latest[s.id];
      return {
        id: s.id,
        name: s.name,
        ok: last ? last.ok === 1 : null,
        code: last?.code ?? null,
        ms: last?.ms ?? null,
        uptimeDay: uptime(day),
        uptimeWeek: uptime(week),
        bars,
      };
    }),
  };
}

/** The summary before the first check. */
export function emptySummary(env) {
  return buildSummary(services(env), [], [], Date.now());
}

/**
 * Checks every service, adds the results to their half hour's totals (kept 8 days), keeps each
 * service's last check and makes the summary the page shows.
 */
export async function runChecks(env, now = Date.now()) {
  const list = services(env);
  const results = await Promise.all(list.map(async (s) => ({ s, r: await check(env, s) })));
  const start = bucketOf(now);
  await env.DB.batch([
    ...results.flatMap(({ s, r }) => [
      env.DB.prepare(
        'INSERT INTO buckets (service, start, checks, ok) VALUES (?, ?, 1, ?) ' +
          'ON CONFLICT (service, start) DO UPDATE SET checks = checks + 1, ok = ok + excluded.ok',
      ).bind(s.id, start, r.ok ? 1 : 0),
      env.DB.prepare(
        'INSERT OR REPLACE INTO latest (service, ok, code, ms, ts) VALUES (?, ?, ?, ?, ?)',
      ).bind(s.id, r.ok ? 1 : 0, r.code, r.ms, now),
    ]),
    env.DB.prepare('DELETE FROM buckets WHERE start < ?').bind(start - 8 * DAY),
  ]);
  const [latest, buckets] = await env.DB.batch([
    env.DB.prepare('SELECT service, ok, code, ms, ts FROM latest ORDER BY ts DESC'),
    env.DB.prepare('SELECT service, start, checks, ok FROM buckets WHERE start > ?').bind(
      start - 7 * DAY,
    ),
  ]);
  const summary = buildSummary(list, latest.results, buckets.results, now);
  await env.DB.prepare('INSERT OR REPLACE INTO summary (id, json) VALUES (1, ?)')
    .bind(JSON.stringify(summary))
    .run();
  return summary;
}

/** The summary of the last check: one row. */
export async function readSummary(env) {
  const row = await env.DB.prepare('SELECT json FROM summary WHERE id = 1').first();
  return row ? JSON.parse(row.json) : emptySummary(env);
}
