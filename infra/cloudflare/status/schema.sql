-- The status page's data (infra/cloudflare/status). Apply it after changing it (the Deploy
-- workflow does, before it updates the Worker); it is safe to run again.

-- Every check: one row per service every 5 minutes, kept for 30 days.
CREATE TABLE IF NOT EXISTS checks (
  ts INTEGER NOT NULL,
  service TEXT NOT NULL,
  ok INTEGER NOT NULL,
  code INTEGER NOT NULL,
  ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS checks_ts ON checks (ts);
CREATE INDEX IF NOT EXISTS checks_service_ts ON checks (service, ts);

-- Each half hour of checks per service: how many ran and how many passed. The Worker counts the
-- current half hour again after every check; the page's bars and uptimes come from here, so
-- nothing reads the checks in bulk. Kept for 8 days.
CREATE TABLE IF NOT EXISTS buckets (
  service TEXT NOT NULL,
  start INTEGER NOT NULL,
  checks INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  PRIMARY KEY (service, start)
);
CREATE INDEX IF NOT EXISTS buckets_start ON buckets (start);

-- What the page shows as of the last check, as JSON: the one row a visit reads.
CREATE TABLE IF NOT EXISTS summary (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL
);

-- The half hours of the checks already kept (the last 8 days). Running it again changes
-- nothing: each half hour is counted from its checks.
INSERT OR REPLACE INTO buckets (service, start, checks, ok)
SELECT service, (ts / 1800000) * 1800000, COUNT(*), SUM(ok)
FROM checks
WHERE ts >= CAST(strftime('%s', 'now') AS INTEGER) * 1000 - 8 * 86400000
GROUP BY service, ts / 1800000;
