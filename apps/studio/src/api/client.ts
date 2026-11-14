import createClient from 'openapi-fetch';

import type { components, paths } from './openapi.gen';

export type Schemas = components['schemas'];
export type User = Schemas['User'];
export type Project = Schemas['Project'];
export type ProjectList = Schemas['ProjectList'];
export type LoginRequest = Schemas['LoginRequest'];
export type RegisterRequest = Schemas['RegisterRequest'];
export type PageSummary = Schemas['PageSummary'];
export type PublishResult = Schemas['PublishResult'];
export type FormSettings = Schemas['FormSettings'];
export type SiteCheck = Schemas['SiteCheck'];
export type SiteCheckProblem = Schemas['SiteCheckProblem'];
export type VersionConflictBody = Schemas['VersionConflict'];
export type ApiErrorBody = Schemas['Error'];

// Same origin as the studio, so the API's session cookie is sent with every request.
const apiBaseUrl = new URL('/api', window.location.origin).href;

/** Absolute URL of an API path, e.g. `apiUrl('/projects')`. Mocks use it to match requests. */
export function apiUrl(path: `/${string}`): string {
  return `${apiBaseUrl}${path}`;
}

/** Typed client generated from docs/api/openapi.yaml (`pnpm --filter @ssb/studio api:generate`). */
export const api = createClient<paths>({
  baseUrl: apiBaseUrl,
  credentials: 'include',
  // Look fetch up on every call so mocks installed after start-up (MSW) still see the requests.
  fetch: (request) => globalThis.fetch(request),
});

/** A failed API call. `code` comes from the API and decides which message the studio shows. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields: Readonly<Record<string, string>>;
  /** The whole error body, for errors with extra data (e.g. currentVersion of a conflict). */
  readonly body: unknown;

  constructor(
    status: number,
    code: string,
    fields: Readonly<Record<string, string>> = {},
    body: unknown = undefined,
  ) {
    super(`API request failed: ${status} ${code}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.body = body;
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Partial<ApiErrorBody>).code === 'string'
  );
}

export function toApiError(response: Response, body: unknown): ApiError {
  return isErrorBody(body)
    ? new ApiError(response.status, body.code, body.fields, body)
    : new ApiError(response.status, 'unexpected_response');
}

/** Returns the data of a successful call and throws an ApiError for everything else. */
export function unwrap<Data>(result: { data?: Data; error?: unknown; response: Response }): Data {
  if (result.response.ok && result.data !== undefined) return result.data;
  throw toApiError(result.response, result.error);
}
