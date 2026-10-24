import { type DocNode, excerptOf } from '../blog/posts';
import { slugify } from '../blog/text';

/**
 * The blog's data in the mock API (docs/api/openapi.yaml 0.11.0, B19): posts with versions,
 * drafts, scheduled and published posts (a scheduled post goes online when its time comes),
 * pictures kept as data URLs, and stand-ins for the two AI helpers of B22. The requests are in
 * blogHandlers.ts; this file loads without a browser (the browser tests read the demo account
 * through db.ts).
 */

export type PostStatus = 'draft' | 'scheduled' | 'published';

export interface StoredPost {
  id: string;
  title: string;
  slug: string;
  status: PostStatus;
  categories: string[];
  publishAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  body: DocNode;
  excerpt: string;
  version: number;
}

export interface StoredMedia {
  id: string;
  url: string;
  contentType: string;
  size: number;
}

export interface BlogData {
  posts: StoredPost[];
  media: StoredMedia[];
}

export const emptyBlogData = (): BlogData => ({ posts: [], media: [] });

const paragraph = (text: string): DocNode => ({
  type: 'paragraph',
  content: [{ type: 'text', text }],
});

/** The demo blog's posts: one published, one scheduled, one draft. */
export function demoBlogPosts(): BlogData {
  const post = (fields: Partial<StoredPost> & Pick<StoredPost, 'id' | 'title' | 'body'>) => ({
    slug: slugify(fields.title),
    status: 'draft' as PostStatus,
    categories: [],
    publishAt: null,
    publishedAt: null,
    createdAt: '2026-09-10T12:00:00.000Z',
    updatedAt: '2026-09-10T12:00:00.000Z',
    excerpt: excerptOf(fields.body),
    version: 1,
    ...fields,
  });
  return {
    media: [],
    posts: [
      post({
        id: 'post-stadium',
        title: 'Римският стадион',
        status: 'published',
        categories: ['Пловдив', 'Античност'],
        publishedAt: '2026-09-12T12:00:00.000Z',
        updatedAt: '2026-09-12T12:00:00.000Z',
        body: {
          type: 'doc',
          content: [
            paragraph(
              'Как разказах на шестокласниците за състезанията в древния Филипопол – и защо стадионът е под главната улица.',
            ),
            {
              type: 'heading',
              attrs: { level: 2 },
              content: [{ type: 'text', text: 'Под улицата' }],
            },
            paragraph('Само северната част на стадиона се вижда днес; останалото е под къщите.'),
          ],
        },
      }),
      post({
        id: 'post-tobacco',
        title: 'Музеят на тютюна',
        status: 'scheduled',
        categories: ['Музеи'],
        publishAt: '2027-03-01T08:00:00.000Z',
        updatedAt: '2026-10-01T12:00:00.000Z',
        body: { type: 'doc', content: [paragraph('Една малко позната сбирка в Стария град.')] },
      }),
      post({
        id: 'post-treasures',
        title: 'Тракийски съкровища',
        updatedAt: '2026-10-05T12:00:00.000Z',
        body: {
          type: 'doc',
          content: [paragraph('Пет съкровища, които можете да видите отблизо.')],
        },
      }),
    ],
  };
}

/** A project that keeps a blog (the mock database's projects). */
export interface BloggingProject {
  blog?: BlogData;
}

export type SavePostResult =
  | { ok: true; post: StoredPost }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'version_conflict'; currentVersion: number };

export interface PostFields {
  title: string;
  slug?: string;
  body: DocNode;
  excerpt?: string;
  categories: string[];
}

export function blogMethods(
  ownProject: (userId: string, projectId: string) => BloggingProject | undefined,
  save: () => void,
  now: () => Date = () => new Date(),
) {
  const blogOf = (userId: string, projectId: string) => {
    const project = ownProject(userId, projectId);
    if (!project) return undefined;
    project.blog ??= emptyBlogData();
    return project.blog;
  };

  /** A scheduled post whose time has come is published (B19 does it with a job). */
  const settle = (post: StoredPost) => {
    if (post.status === 'scheduled' && post.publishAt && post.publishAt <= now().toISOString()) {
      post.status = 'published';
      post.publishedAt = post.publishAt;
      post.publishAt = null;
    }
    return post;
  };

  const uniqueSlug = (blog: BlogData, wanted: string, postId: string | null) => {
    let slug = wanted;
    for (let n = 2; blog.posts.some((post) => post.slug === slug && post.id !== postId); n += 1) {
      slug = `${wanted}-${n}`;
    }
    return slug;
  };

  const apply = (blog: BlogData, post: StoredPost, fields: PostFields) => {
    post.title = fields.title.trim();
    post.slug = uniqueSlug(blog, fields.slug || slugify(fields.title), post.id);
    post.body = fields.body;
    post.excerpt = fields.excerpt?.trim() || excerptOf(fields.body);
    post.categories = [...new Set(fields.categories.map((category) => category.trim()))].filter(
      Boolean,
    );
    post.updatedAt = now().toISOString();
  };

  return {
    listPosts(userId: string, projectId: string): StoredPost[] | undefined {
      const blog = blogOf(userId, projectId);
      if (!blog) return undefined;
      blog.posts.forEach(settle);
      return [...blog.posts].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },

    getPost(userId: string, projectId: string, postId: string): StoredPost | undefined {
      const post = blogOf(userId, projectId)?.posts.find((item) => item.id === postId);
      return post && settle(post);
    },

    createPost(userId: string, projectId: string, fields: PostFields): StoredPost | undefined {
      const blog = blogOf(userId, projectId);
      if (!blog) return undefined;
      const time = now().toISOString();
      const post: StoredPost = {
        id: `post-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
        title: '',
        slug: '',
        status: 'draft',
        categories: [],
        publishAt: null,
        publishedAt: null,
        createdAt: time,
        updatedAt: time,
        body: fields.body,
        excerpt: '',
        version: 1,
      };
      apply(blog, post, fields);
      blog.posts.push(post);
      save();
      return post;
    },

    savePost(
      userId: string,
      projectId: string,
      postId: string,
      fields: PostFields,
      baseVersion: number,
    ): SavePostResult {
      const blog = blogOf(userId, projectId);
      const post = blog?.posts.find((item) => item.id === postId);
      if (!blog || !post) return { ok: false, reason: 'not_found' };
      if (baseVersion !== post.version) {
        return { ok: false, reason: 'version_conflict', currentVersion: post.version };
      }
      apply(blog, post, fields);
      post.version += 1;
      save();
      return { ok: true, post };
    },

    deletePost(userId: string, projectId: string, postId: string): boolean {
      const blog = blogOf(userId, projectId);
      const index = blog?.posts.findIndex((item) => item.id === postId) ?? -1;
      if (!blog || index < 0) return false;
      blog.posts.splice(index, 1);
      save();
      return true;
    },

    publishPost(
      userId: string,
      projectId: string,
      postId: string,
      at: string | null,
    ): StoredPost | undefined {
      const post = blogOf(userId, projectId)?.posts.find((item) => item.id === postId);
      if (!post) return undefined;
      const time = now().toISOString();
      if (at && at > time) {
        post.status = 'scheduled';
        post.publishAt = at;
      } else {
        post.status = 'published';
        post.publishAt = null;
        post.publishedAt = post.publishedAt ?? time;
      }
      post.updatedAt = time;
      post.version += 1;
      save();
      return post;
    },

    unpublishPost(userId: string, projectId: string, postId: string): StoredPost | undefined {
      const post = blogOf(userId, projectId)?.posts.find((item) => item.id === postId);
      if (!post) return undefined;
      post.status = 'draft';
      post.publishAt = null;
      post.publishedAt = null;
      post.updatedAt = now().toISOString();
      post.version += 1;
      save();
      return post;
    },

    addMedia(
      userId: string,
      projectId: string,
      media: Omit<StoredMedia, 'id'>,
    ): StoredMedia | undefined {
      const blog = blogOf(userId, projectId);
      if (!blog) return undefined;
      const stored = { id: `media-${blog.media.length + 1}`, ...media };
      blog.media.push(stored);
      save();
      return stored;
    },
  };
}

export type BlogDb = ReturnType<typeof blogMethods>;

/** The text with capitals at the start of sentences, no space before punctuation and a full stop at the end. */
export function standInPunctuation(text: string): string {
  const tidy = text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:?!])/g, '$1')
    .trim();
  const capitals = tidy.replace(
    /(^|[.?!]\s+)(\p{Ll})/gu,
    (_, before: string, letter: string) => `${before}${letter.toLocaleUpperCase()}`,
  );
  return /[.?!…]$/.test(capitals) ? capitals : `${capitals}.`;
}

/** A description to start from: what the post is about. The author must check it. */
export function standInAltText(context: string, language: 'bg' | 'en'): string {
  // A painting of the studio says what is on it ("…На нея: 2 звезди; текст „…“. Цветове: …").
  const drawn = /(?:На нея|On it): (.+?)\.(?: (?:Цветове|Colours): (.+?)\.)?$/m.exec(context);
  if (drawn) {
    const [, what = '', colours] = drawn;
    if (language === 'en') return `A painting with ${what}${colours ? ` in ${colours}` : ''}`;
    return `Рисунка с ${what}${colours ? ` в цветове ${colours}` : ''}`;
  }
  const title = context.split('\n')[0]?.trim().slice(0, 120) ?? '';
  if (language === 'en') return title ? `A picture for “${title}”` : 'A picture';
  return title ? `Снимка към „${title}“` : 'Снимка';
}
