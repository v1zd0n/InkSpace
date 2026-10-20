import { api, ApiError, type Schemas, unwrap } from './client';

export type Post = Schemas['Post'];
export type PostSummary = Schemas['PostSummary'];
export type PostStatus = Schemas['PostStatus'];
export type PostBody = Schemas['PostBody'];
export type PostInput = Schemas['PostInput'];
export type Media = Schemas['Media'];

/** Saving a post that changed elsewhere (`409 version_conflict`). */
export class PostConflictError extends Error {
  readonly currentVersion: number;

  constructor(currentVersion: number) {
    super(`The post changed elsewhere (now version ${currentVersion})`);
    this.name = 'PostConflictError';
    this.currentVersion = currentVersion;
  }
}

const project = (projectId: string) => ({ params: { path: { projectId } } });
const post = (projectId: string, postId: string) => ({ params: { path: { projectId, postId } } });

export async function listPosts(projectId: string): Promise<PostSummary[]> {
  return unwrap(await api.GET('/projects/{projectId}/posts', project(projectId))).items;
}

export async function createPost(projectId: string, input: PostInput): Promise<Post> {
  return unwrap(
    await api.POST('/projects/{projectId}/posts', { ...project(projectId), body: input }),
  );
}

export async function getPost(projectId: string, postId: string): Promise<Post> {
  return unwrap(await api.GET('/projects/{projectId}/posts/{postId}', post(projectId, postId)));
}

/** Saves a post on top of `baseVersion`; a newer version elsewhere is a `PostConflictError`. */
export async function savePost(
  projectId: string,
  postId: string,
  input: PostInput,
  baseVersion: number,
): Promise<Post> {
  const result = await api.PUT('/projects/{projectId}/posts/{postId}', {
    ...post(projectId, postId),
    body: { ...input, baseVersion },
  });
  if (result.response.status === 409) {
    const body = result.error as { currentVersion?: number } | undefined;
    throw new PostConflictError(body?.currentVersion ?? baseVersion);
  }
  return unwrap(result);
}

export async function deletePost(projectId: string, postId: string): Promise<void> {
  const { response, error } = await api.DELETE(
    '/projects/{projectId}/posts/{postId}',
    post(projectId, postId),
  );
  if (!response.ok)
    throw new ApiError(
      response.status,
      (error as { code?: string })?.code ?? 'unexpected_response',
    );
}

/** Publishes now (`at` null or passed), or schedules the post for `at`. */
export async function publishPost(
  projectId: string,
  postId: string,
  at: string | null = null,
): Promise<Post> {
  return unwrap(
    await api.POST('/projects/{projectId}/posts/{postId}/publish', {
      ...post(projectId, postId),
      body: { at },
    }),
  );
}

export async function unpublishPost(projectId: string, postId: string): Promise<Post> {
  return unwrap(
    await api.POST('/projects/{projectId}/posts/{postId}/unpublish', post(projectId, postId)),
  );
}

/** Uploads a picture for the site; `url` is where it shows. */
export async function uploadMedia(
  projectId: string,
  file: Blob,
  name = 'picture.jpg',
): Promise<Media> {
  return unwrap(
    await api.POST('/projects/{projectId}/media', {
      ...project(projectId),
      body: { file: file as unknown as string },
      bodySerializer: (body) => {
        const form = new FormData();
        form.append('file', body.file as unknown as Blob, name);
        return form;
      },
    }),
  );
}

/** A suggested description of a picture (B22); the author reads and confirms it. */
export async function suggestAltText(
  projectId: string,
  image: string,
  context: string,
  language: 'bg' | 'en',
): Promise<string> {
  const { alt } = unwrap(
    await api.POST('/projects/{projectId}/assistant/alt-text', {
      ...project(projectId),
      body: { image, context, language },
    }),
  );
  return alt;
}

/** Dictated text with punctuation (B22); the caller checks the words stayed the same. */
export async function cleanText(
  projectId: string,
  text: string,
  language: 'bg' | 'en',
): Promise<string> {
  return unwrap(
    await api.POST('/projects/{projectId}/assistant/clean-text', {
      ...project(projectId),
      body: { text, language },
    }),
  ).text;
}
