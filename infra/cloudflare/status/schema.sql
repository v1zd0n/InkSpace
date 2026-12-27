-- The status page's data (infra/cloudflare/status). Apply it after changing it (the Deploy
-- workflow does, before it updates the Worker); it is safe to run again.

-- The last check of each service: four rows, replaced by every check.
CREATE TABLE IF NOT EXISTS latest (
  service TEXT PRIMARY KEY,
  ok INTEGER NOT NULL,
  code INTEGER NOT NULL,
  ms INTEGER NOT NULL,
  ts INTEGER NOT NULL
);

-- Each half hour of checks per service: how many ran and how many passed. Every check adds
-- itself here, so nothing ever counts checks again; the page's bars and uptimes come from here.
-- Kept for 8 days.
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

-- Until December 2026 every check was also kept in `checks` for 30 days, and each check counted
-- its half hour again from it. D1 never runs ANALYZE, so that count read the whole table through
-- the (service, ts) index: about 34,000 rows every 5 minutes, over the daily limit. Nothing
-- reads `checks` now.
DROP TABLE IF EXISTS checks;
