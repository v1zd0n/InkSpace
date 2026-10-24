import { api, type Schemas, unwrap } from './client';

export type DescriptionRewriteRequest = Schemas['DescriptionRewriteRequest'];

/**
 * The page description in more natural words, from the AI service (optional, A24). The studio
 * keeps its own description when this fails (see `naturalDescription` of @ssb/a11y).
 */
export async function rewriteDescription(
  projectId: string,
  body: DescriptionRewriteRequest,
  signal?: AbortSignal,
): Promise<string> {
  const { text } = unwrap(
    await api.POST('/projects/{projectId}/assistant/describe', {
      params: { path: { projectId } },
      body,
      signal,
    }),
  );
  return text;
}
