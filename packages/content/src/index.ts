import type { PostBody } from './body.js';

export {
  type DocMark,
  type DocNode,
  depthOf,
  docText,
  excerptOf,
  maxDepth,
  mediaOf,
  nodesOf,
  type PostBody,
  postBodySchema,
} from './body.js';
export { renderPostBody, safeHref } from './html.js';
export { postSlugPattern, slugify } from './slug.js';

/** What a post may be. */
export const postStatuses = ['draft', 'scheduled', 'published'] as const;
export type PostStatus = (typeof postStatuses)[number];

/** A published post, as the build service needs it to make the post's page. */
export interface PublishedPost {
  slug: string;
  title: string;
  excerpt: string;
  categories: string[];
  /** When it went online (ISO 8601). */
  publishedAt: string;
  body: PostBody;
}
