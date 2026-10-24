import { describe, expect, it } from 'vitest';

import { login } from '../api/auth';
import {
  cleanText,
  createPost,
  deletePost,
  getPost,
  listPosts,
  PostConflictError,
  publishPost,
  savePost,
  suggestAltText,
  unpublishPost,
  uploadMedia,
} from '../api/blog';
import { asPostBody, emptyDoc } from '../blog/posts';
import { demoAccount } from './db';
import {
  type BloggingProject,
  blogMethods,
  demoBlogPosts,
  standInAltText,
  standInPunctuation,
} from './blog';

const loginDemo = () => login({ email: demoAccount.email, password: demoAccount.password });
const input = (title: string) => ({ title, body: asPostBody(emptyDoc()), categories: [] });

describe('the blog of the mock API', () => {
  it('lists the demo posts, newest change first, and needs a session', async () => {
    await expect(listPosts('demo-blog')).rejects.toMatchObject({ status: 401 });
    await loginDemo();
    const posts = await listPosts('demo-blog');
    expect(posts.map((post) => [post.title, post.status])).toEqual([
      ['Тракийски съкровища', 'draft'],
      ['Музеят на тютюна', 'scheduled'],
      ['Римският стадион', 'published'],
    ]);
    expect(posts[2]).not.toHaveProperty('body');
    await expect(listPosts('missing')).rejects.toMatchObject({ status: 404 });
  });

  it('writes, saves on top of a version, refuses an old one, and deletes', async () => {
    await loginDemo();
    const post = await createPost('demo-blog', {
      ...input('Римският стадион'),
      categories: ['Пловдив'],
    });
    expect(post).toMatchObject({ status: 'draft', version: 1, slug: 'rimskiyat-stadion-2' });
    const saved = await savePost('demo-blog', post.id, input('Нов стадион'), post.version);
    expect(saved).toMatchObject({ title: 'Нов стадион', slug: 'nov-stadion', version: 2 });
    await expect(savePost('demo-blog', post.id, input('Старо'), 1)).rejects.toEqual(
      new PostConflictError(2),
    );
    expect((await getPost('demo-blog', post.id)).title).toBe('Нов стадион');
    await deletePost('demo-blog', post.id);
    await expect(getPost('demo-blog', post.id)).rejects.toMatchObject({ status: 404 });
    await expect(createPost('demo-blog', { ...input(''), categories: [] })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('publishes now or at a time, and takes a post back to a draft', async () => {
    await loginDemo();
    const post = await createPost('demo-blog', input('Тракийско злато'));
    const later = new Date(Date.now() + 3_600_000).toISOString();
    expect(await publishPost('demo-blog', post.id, later)).toMatchObject({
      status: 'scheduled',
      publishAt: later,
    });
    const now = await publishPost('demo-blog', post.id);
    expect(now.status).toBe('published');
    expect(now.publishedAt).not.toBeNull();
    expect(await unpublishPost('demo-blog', post.id)).toMatchObject({
      status: 'draft',
      publishedAt: null,
    });
  });

  it('keeps pictures and answers for the two AI helpers', async () => {
    await loginDemo();
    const picture = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    const media = await uploadMedia('demo-blog', picture, 'a.png');
    expect(media).toMatchObject({ contentType: 'image/png', size: 3 });
    expect(media.url).toMatch(/^data:image\/png;base64,AQID$/);
    await expect(
      uploadMedia('demo-blog', new Blob(['x'], { type: 'text/plain' })),
    ).rejects.toMatchObject({ status: 415 });
    expect(await suggestAltText('demo-blog', media.url, 'Римският стадион\n…', 'bg')).toBe(
      'Снимка към „Римският стадион“',
    );
    expect(await cleanText('demo-blog', 'здравейте аз съм мария', 'bg')).toBe(
      'Здравейте аз съм мария.',
    );
  });
});

describe('the blog data', () => {
  it('publishes a scheduled post when its time comes', () => {
    const project: BloggingProject = { blog: demoBlogPosts() };
    let time = new Date('2027-02-28T12:00:00.000Z');
    const blog = blogMethods(
      (userId, projectId) => (userId === 'u' && projectId === 'p' ? project : undefined),
      () => undefined,
      () => time,
    );
    expect(blog.getPost('u', 'p', 'post-tobacco')?.status).toBe('scheduled');
    time = new Date('2027-03-01T09:00:00.000Z');
    expect(blog.getPost('u', 'p', 'post-tobacco')).toMatchObject({
      status: 'published',
      publishedAt: '2027-03-01T08:00:00.000Z',
      publishAt: null,
    });
    expect(blog.listPosts('x', 'p')).toBeUndefined();
  });

  it('tidies punctuation without changing a word, and suggests a description to start from', () => {
    expect(standInPunctuation('вярно ли е ?  да  ,  така е')).toBe('Вярно ли е? Да, така е.');
    expect(standInPunctuation('Готово!')).toBe('Готово!');
    expect(standInAltText('', 'bg')).toBe('Снимка');
    expect(
      standInAltText(
        'Моят блог\nРисунка 512 на 512 без фон. На нея: 2 звезди. Цветове: жълто, синьо.',
        'bg',
      ),
    ).toBe('Рисунка с 2 звезди в цветове жълто, синьо');
    expect(standInAltText('The Roman stadium', 'en')).toBe('A picture for “The Roman stadium”');
  });
});
