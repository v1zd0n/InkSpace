#!/usr/bin/env bash
# A backup of the production server (docker-compose.prod.yml): the database, the pictures and
# the published sites, in one dated folder. Old backups are removed after KEEP_DAYS.
#
#   scripts/backup.sh [folder]        default folder: ./backups
#   KEEP_DAYS=30 scripts/backup.sh    keep a month (default 14 days)
#
# Every night from cron on the server (crontab -e):
#   30 3 * * * cd /srv/inkspace && scripts/backup.sh >> backups/backup.log 2>&1
# and copy them off the server, e.g. from another computer:
#   rsync -a server:/srv/inkspace/backups/ ~/site-backups/
#
# Restoring: docs/hosting.md, "Backups".
set -euo pipefail

compose_file="${COMPOSE_FILE:-docker-compose.prod.yml}"
# The Compose project of docker-compose.prod.yml (its old name: its volumes are named after it).
project="${COMPOSE_PROJECT:-sketch-site-builder-prod}"
target="${1:-backups}"
keep_days="${KEEP_DAYS:-14}"

stamp="$(date -u +%Y-%m-%dT%H%M%SZ)"
folder="$target/$stamp"
mkdir -p "$folder"

# The database: accounts, projects, pages with all their versions, posts, messages.
docker compose -f "$compose_file" exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > "$folder/db.sql.gz"

# The pictures and the published sites, each volume as one archive.
for volume in storage-data sites-data; do
  docker run --rm -v "${project}_${volume}:/data:ro" -v "$(cd "$folder" && pwd):/out" \
    alpine tar czf "/out/${volume}.tgz" -C /data .
done

# A backup is only finished when every part is there and not empty (a gzip of an empty dump
# is a few bytes, so the dump is looked into).
if [ "$(gzip -dc "$folder/db.sql.gz" | head -c 1 | wc -c)" -eq 0 ]; then
  echo "backup $stamp: the database dump is empty" >&2
  exit 1
fi
for part in storage-data.tgz sites-data.tgz; do
  if [ ! -s "$folder/$part" ]; then
    echo "backup $stamp: $part is missing or empty" >&2
    exit 1
  fi
done

# Old backups go; only dated folders this script made are touched.
find "$target" -mindepth 1 -maxdepth 1 -type d -name '20*Z' -mtime "+$keep_days" \
  -exec rm -rf {} +

echo "backup $stamp: $(du -sh "$folder" | cut -f1) in $folder"
