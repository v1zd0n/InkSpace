import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('./backup.sh', import.meta.url));

/**
 * A stand-in `docker` that writes what each part of the backup would: a database dump for
 * `compose exec`, and an archive into the mounted output folder for `run … tar`.
 */
function fakeDocker(bin, log, { emptyDump = false } = {}) {
  writeFileSync(
    join(bin, 'docker'),
    `#!/usr/bin/env bash
echo "$*" >> "${log}"
if [ "$1" = compose ]; then
  ${emptyDump ? 'exit 0' : 'echo "-- PostgreSQL database dump"'}
elif [ "$1" = run ]; then
  out=""; name=""
  for arg in "$@"; do
    case "$arg" in
      *:/out) out="\${arg%:/out}" ;;
      /out/*) name="\${arg#/out/}" ;;
    esac
  done
  echo archive > "$out/$name"
fi
`,
  );
  chmodSync(join(bin, 'docker'), 0o755);
}

function run(dir, env = {}) {
  return execFileSync('bash', [script, join(dir, 'backups')], {
    cwd: dir,
    env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, ...env },
    encoding: 'utf8',
  });
}

function setup(options) {
  const dir = mkdtempSync(join(tmpdir(), 'ssb-backup-'));
  mkdirSync(join(dir, 'bin'));
  const log = join(dir, 'docker.log');
  fakeDocker(join(dir, 'bin'), log, options);
  return { dir, log };
}

describe('scripts/backup.sh', () => {
  it('saves the database, the pictures and the sites in one dated folder', () => {
    const { dir, log } = setup();
    const said = run(dir);
    const [folder] = readdirSync(join(dir, 'backups'));
    expect(folder).toMatch(/^20\d\d-\d\d-\d\dT\d{6}Z$/);
    expect(readdirSync(join(dir, 'backups', folder)).sort()).toEqual([
      'db.sql.gz',
      'sites-data.tgz',
      'storage-data.tgz',
    ]);
    expect(said).toContain(`backup ${folder}:`);
    const calls = readFileSync(log, 'utf8');
    expect(calls).toContain('compose -f docker-compose.prod.yml exec -T db');
    // The volumes are read only, under the production project's names.
    expect(calls).toContain('sketch-site-builder-prod_storage-data:/data:ro');
    expect(calls).toContain('sketch-site-builder-prod_sites-data:/data:ro');
  });

  it('removes backups older than KEEP_DAYS and nothing it did not make', () => {
    const { dir } = setup();
    const old = join(dir, 'backups', '2026-01-01T030000Z');
    const keep = join(dir, 'backups', 'my-notes');
    mkdirSync(old, { recursive: true });
    mkdirSync(keep);
    const longAgo = new Date('2026-01-01T03:00:00Z');
    utimesSync(old, longAgo, longAgo);
    utimesSync(keep, longAgo, longAgo);
    run(dir, { KEEP_DAYS: '14' });
    expect(existsSync(old)).toBe(false);
    expect(existsSync(keep)).toBe(true);
    expect(readdirSync(join(dir, 'backups'))).toHaveLength(2);
  });

  it('fails when a part is empty, so cron mails the error', () => {
    const { dir } = setup({ emptyDump: true });
    expect(() => run(dir)).toThrow(/the database dump is empty/);
    const { dir: other } = setup();
    writeFileSync(
      join(other, 'bin', 'docker'),
      '#!/usr/bin/env bash\n[ "$1" = compose ] && echo dump\nexit 0\n',
    );
    expect(() => run(other)).toThrow(/storage-data.tgz is missing or empty/);
  });
});
