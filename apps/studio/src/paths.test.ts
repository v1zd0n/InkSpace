import { describe, expect, it } from 'vitest';

import { loginPathFor, paths } from './paths';

describe('paths', () => {
  it('builds project paths', () => {
    expect(paths.editor('demo-blog')).toBe('/p/demo-blog/edit');
    expect(paths.manage('demo-blog')).toBe('/p/demo-blog/manage');
    expect(paths.managePanel('demo-blog', 'forms')).toBe('/p/demo-blog/manage/forms');
    expect(paths.blog('demo-blog')).toBe('/p/demo-blog/blog');
    expect(paths.post('demo-blog', 'post-stadium')).toBe('/p/demo-blog/blog/post-stadium');
  });

  it('encodes unusual project ids', () => {
    expect(paths.editor('a/b c')).toBe('/p/a%2Fb%20c/edit');
  });
});

describe('loginPathFor', () => {
  it('remembers the page to come back to', () => {
    expect(loginPathFor('http://localhost/p/demo-blog/edit?tab=layers')).toBe(
      '/login?redirectTo=%2Fp%2Fdemo-blog%2Fedit%3Ftab%3Dlayers',
    );
  });

  it('does not add redirectTo for the default page', () => {
    expect(loginPathFor('http://localhost/projects')).toBe('/login');
  });
});
