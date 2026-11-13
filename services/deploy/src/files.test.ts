import { describe, expect, it } from 'vitest';

import { checkFiles, contentType, sha1, toBytes } from './files.js';
import type { DeployError } from './types.js';

describe('files', () => {
  it('turns text into UTF-8 bytes and keeps bytes', () => {
    expect(toBytes('я')).toEqual(new Uint8Array([0xd1, 0x8f]));
    const bytes = new Uint8Array([1, 2]);
    expect(toBytes(bytes)).toBe(bytes);
  });

  it('knows the content type of the files a build writes', () => {
    expect(contentType('index.html')).toBe('text/html; charset=utf-8');
    expect(contentType('fonts/lora-cyrillic-400.woff2')).toBe('font/woff2');
    expect(contentType('media/a.webp')).toBe('image/webp');
    expect(contentType('sitemap.xml')).toBe('application/xml');
    expect(contentType('site.webmanifest')).toBe('application/manifest+json');
    expect(contentType('favicon.svg')).toBe('image/svg+xml');
    expect(contentType('something.bin')).toBe('application/octet-stream');
  });

  it('hashes contents with SHA-1 (what host APIs use to skip known files)', () => {
    expect(sha1('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
  });

  it('accepts a built site with an index.html', () => {
    expect(() => checkFiles(new Map([['index.html', '<!doctype html>']]))).not.toThrow();
  });

  it('refuses an empty site, a site without index.html and paths that leave the folder', () => {
    const codeOf = (files: Map<string, string>) => {
      try {
        checkFiles(files);
        return null;
      } catch (error) {
        return (error as DeployError).code;
      }
    };
    expect(codeOf(new Map())).toBe('no_index');
    expect(codeOf(new Map([['a.html', 'x']]))).toBe('no_index');
    for (const bad of ['../x', '/etc/passwd', 'a\\b', 'a//b', 'C:/x', 'a/./b', 'a/']) {
      expect(
        codeOf(
          new Map([
            ['index.html', 'x'],
            [bad, 'x'],
          ]),
        ),
      ).toBe('bad_path');
    }
  });
});
