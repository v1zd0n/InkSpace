import { describe, expect, it } from 'vitest';

import { safeRedirectPath } from './safeRedirect';

describe('safeRedirectPath', () => {
  it('keeps paths inside the studio, with their query and hash', () => {
    expect(safeRedirectPath('/p/demo-blog/edit')).toBe('/p/demo-blog/edit');
    expect(safeRedirectPath('/projects?sort=name#top')).toBe('/projects?sort=name#top');
  });

  it('falls back for missing values', () => {
    expect(safeRedirectPath(null)).toBe('/projects');
    expect(safeRedirectPath('')).toBe('/projects');
  });

  it('refuses addresses that would leave the studio', () => {
    expect(safeRedirectPath('https://evil.example')).toBe('/projects');
    expect(safeRedirectPath('//evil.example/path')).toBe('/projects');
    expect(safeRedirectPath('/\\evil.example')).toBe('/projects');
    expect(safeRedirectPath('javascript:alert(1)')).toBe('/projects');
  });

  it('refuses relative paths', () => {
    expect(safeRedirectPath('projects')).toBe('/projects');
  });

  it('uses the given fallback', () => {
    expect(safeRedirectPath(null, '/new')).toBe('/new');
  });
});
