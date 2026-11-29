-- The status page's checks (infra/cloudflare/status). One row per service every 5 minutes,
-- kept for 30 days.
CREATE TABLE IF NOT EXISTS checks (
  ts INTEGER NOT NULL,
  service TEXT NOT NULL,
  ok INTEGER NOT NULL,
  code INTEGER NOT NULL,
  ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS checks_ts ON checks (ts);
CREATE INDEX IF NOT EXISTS checks_service_ts ON checks (service, ts);
