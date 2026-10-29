import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { zipAdapter } from './zip.js';

describe('zipAdapter', () => {
  it('puts every file of the site into one ZIP to download', async () => {
    const files = new Map<string, string | Uint8Array>([
      ['index.html', '<!doctype html><title>Пекарна</title>'],
      ['za-nas/index.html', '<!doctype html>'],
      ['media/a.png', new Uint8Array([137, 80, 78, 71])],
    ]);
    const result = await zipAdapter().deploy({ site: 'pekarna', files });
    expect(result.adapter).toBe('zip');
    expect(result.url).toBeNull();
    expect(result.fileCount).toBe(3);
    expect(result.download?.fileName).toBe('pekarna.zip');
    const unzipped = unzipSync(result.download!.bytes);
    expect(Object.keys(unzipped).sort()).toEqual([
      'index.html',
      'media/a.png',
      'za-nas/index.html',
    ]);
    expect(strFromU8(unzipped['index.html']!)).toContain('Пекарна');
    expect(unzipped['media/a.png']).toEqual(new Uint8Array([137, 80, 78, 71]));
  });

  it('refuses a site without index.html', async () => {
    await expect(zipAdapter().deploy({ site: 'x', files: new Map() })).rejects.toMatchObject({
      code: 'no_index',
    });
  });
});
