// The status page at https://status.inkspace.app/: every 5 minutes (a cron trigger) it checks
// the studio, the API, the runtime of published sites (forms) and the sites Worker, keeps the
// results in D1 and shows them. It runs on Cloudflare, so it still answers when the server on
// AWS is down. A visit reads one row of D1, the summary each check leaves (status.js).
//
// Bindings (infra/cloudflare/README.md): DB (D1, schema.sql), SITES (service binding to the
// sites Worker), BASE_DOMAIN (e.g. inkspace.app).

import { readSummary, runChecks } from './status.js';

const escape = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const percent = (value) =>
  value === null || value === undefined ? '—' : `${(value * 100).toFixed(value === 1 ? 0 : 2)}%`;

function page(data, base) {
  const allOk = data.services.every((s) => s.ok);
  const anyKnown = data.services.some((s) => s.ok !== null);
  const headline = data.unavailable
    ? 'Данните за състоянието временно не са достъпни'
    : !anyKnown
      ? 'Още няма проверки'
      : allOk
        ? 'Всичко работи'
        : 'Някои услуги не работят';
  const state = !anyKnown ? 'unknown' : allOk ? 'up' : 'down';
  const when = data.checkedAt
    ? new Date(data.checkedAt).toLocaleString('bg-BG', { timeZone: 'Europe/Sofia' })
    : '—';
  const rows = data.services
    .map((s) => {
      const label = s.ok === null ? 'Няма данни' : s.ok ? 'Работи' : 'Не работи';
      const cls = s.ok === null ? 'unknown' : s.ok ? 'up' : 'down';
      const bars = s.bars
        .map((ok) => `<i class="${ok === null ? 'unknown' : ok ? 'up' : 'down'}"></i>`)
        .join('');
      return `<li class="service">
  <div class="row"><h2>${escape(s.name)}</h2><span class="pill ${cls}">${label}</span></div>
  <div class="bars" role="img" aria-label="Последните 24 часа, по половин час">${bars}</div>
  <p class="meta">24 часа: ${percent(s.uptimeDay)} · 7 дни: ${percent(s.uptimeWeek)}${s.ms !== null ? ` · ${s.ms} ms` : ''}</p>
</li>`;
    })
    .join('\n');
  return `<!doctype html>
<html lang="bg">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="60">
<title>InkSpace: състояние</title>
<style>
:root{--bg:#faf8f4;--fg:#1d1b18;--muted:#5f5a52;--card:#fff;--line:#e6e1d8;--up:#1f7a44;--down:#b3261e;--unknown:#9a948a}
@media (prefers-color-scheme:dark){:root{--bg:#161513;--fg:#f1ede6;--muted:#b3ada3;--card:#211f1c;--line:#34312c;--up:#4cc27f;--down:#ff7a6e;--unknown:#6f6a62}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:44rem;margin:0 auto;padding:2.5rem 1rem 4rem}
header{display:flex;align-items:center;gap:.75rem;margin-bottom:1.5rem}
header a{color:inherit;font-weight:700;font-size:1.25rem;text-decoration:none}
.banner{border-radius:12px;padding:1rem 1.25rem;margin-bottom:1.5rem;color:#fff;font-weight:600;font-size:1.125rem}
.banner.up{background:var(--up)}.banner.down{background:var(--down)}.banner.unknown{background:var(--unknown)}
.banner small{display:block;font-weight:400;font-size:.875rem;opacity:.9}
ul{list-style:none;margin:0;padding:0;display:grid;gap:.75rem}
.service{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:1rem 1.25rem}
.row{display:flex;justify-content:space-between;align-items:center;gap:1rem}
h2{font-size:1rem;margin:0}
.pill{font-size:.8125rem;font-weight:600;padding:.125rem .625rem;border-radius:99px;border:1px solid currentColor}
.pill.up{color:var(--up)}.pill.down{color:var(--down)}.pill.unknown{color:var(--unknown)}
.bars{display:flex;gap:2px;margin:.75rem 0 .5rem;height:28px}
.bars i{flex:1;border-radius:2px;background:var(--unknown)}
.bars i.up{background:var(--up)}.bars i.down{background:var(--down)}
.meta{margin:0;color:var(--muted);font-size:.875rem}
footer{margin-top:2rem;color:var(--muted);font-size:.875rem}
footer a{color:inherit}
</style>
</head>
<body>
<main>
<header><a href="https://${escape(base)}/">InkSpace</a><span aria-hidden="true">·</span><span>състояние на услугите</span></header>
<div class="banner ${state}" role="status">${headline}<small>Последна проверка: ${escape(when)}</small></div>
<ul>
${rows}
</ul>
<footer>Проверява се на всеки 5 минути. Данните са и като <a href="/api/status">JSON</a>.</footer>
</main>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
    }
    if (url.pathname !== '/' && url.pathname !== '/api/status') {
      return new Response('Not found', { status: 404 });
    }
    // When D1 cannot be read (its daily limit, an outage), the page still answers and says so.
    let data;
    try {
      data = await readSummary(env);
    } catch {
      data = { unavailable: true, checkedAt: null, services: [] };
    }
    const status = data.unavailable ? 503 : 200;
    if (url.pathname === '/api/status') {
      return Response.json(data, {
        status,
        headers: { 'cache-control': 'no-cache', 'access-control-allow-origin': '*' },
      });
    }
    return new Response(page(data, env.BASE_DOMAIN), {
      status,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
      },
    });
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runChecks(env));
  },
};
