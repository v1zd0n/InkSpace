import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { subdomainAdapter, subdomainUrl } from './subdomain.js';

const site = (title: string) =>
  new Map<string, string | Uint8Array>([
    ['index.html', `<title>${title}</title>`],
    ['za-nas/index.html', 'about'],
  ]);

describe('subdomainAdapter', () => {
  const setup = () => {
    const root = mkdtempSync(join(tmpdir(), 'sites-'));
    return { root, adapter: subdomainAdapter({ root, baseDomain: 'ssb.example' }) };
  };

  it('writes the site into its own folder and answers its address', async () => {
    const { root, adapter } = setup();
    const result = await adapter.deploy({ site: 'pekarna', files: site('one') });
    expect(result).toMatchObject({ adapter: 'subdomain', url: 'https://pekarna.ssb.example/' });
    expect(result.fileCount).toBe(2);
    expect(readFileSync(join(root, 'pekarna', 'index.html'), 'utf8')).toBe('<title>one</title>');
    expect(readFileSync(join(root, 'pekarna', 'za-nas', 'index.html'), 'utf8')).toBe('about');
  });

  it('uses http when asked, for sites on localhost', async () => {
    const root = mkdtempSync(join(tmpdir(), 'sites-'));
    const adapter = subdomainAdapter({ root, baseDomain: 'localhost:3000', scheme: 'http' });
    const result = await adapter.deploy({ site: 'pekarna', files: site('one') });
    expect(result.url).toBe('http://pekarna.localhost:3000/');
    expect(subdomainUrl('pekarna', { baseDomain: 'ssb.example' })).toBe(
      'https://pekarna.ssb.example/',
    );
  });

  it('replaces the previous version whole, with no old files or temporary folders left', async () => {
    const { root, adapter } = setup();
    await adapter.deploy({ site: 'pekarna', files: site('one') });
    await adapter.deploy({
      site: 'pekarna',
      files: new Map([['index.html', '<title>two</title>']]),
    });
    expect(readFileSync(join(root, 'pekarna', 'index.html'), 'utf8')).toBe('<title>two</title>');
    expect(existsSync(join(root, 'pekarna', 'za-nas'))).toBe(false);
    expect(readdirSync(root)).toEqual(['pekarna']);
  });

  it('refuses names that are not a valid or free subdomain', async () => {
    const { adapter } = setup();
    for (const name of ['', 'Pekarna', '-a', 'a-', 'a.b', '../x', 'www', 'api', 'a'.repeat(64)]) {
      await expect(adapter.deploy({ site: name, files: site('x') })).rejects.toMatchObject({
        code: 'bad_site_name',
      });
    }
  });
});
