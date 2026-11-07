/**
 * An error the API answers on purpose. The body is `{ code, message, ...extra }`: `code` is
 * machine-readable (the studio turns it into a translated message), `message` is for developers.
 */
export class HttpError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'HttpError';
  }

  get body(): Record<string, unknown> {
    return { code: this.code, message: this.message, ...this.extra };
  }
}

export const unauthorized = () => new HttpError(401, 'unauthorized', 'There is no valid session');

export const forbidden = () =>
  new HttpError(403, 'forbidden', 'Your role in this project does not allow this');

export const notFound = (what = 'Resource') =>
  new HttpError(404, 'not_found', `${what} does not exist or belongs to someone else`);

export const versionConflict = (what: 'page' | 'site' | 'post', currentVersion: number) =>
  new HttpError(409, 'version_conflict', `The ${what} changed since baseVersion`, {
    currentVersion,
  });

export const invalidOperations = (message: string) =>
  new HttpError(400, 'invalid_operations', message);

/** The error code for a field-level validation problem, e.g. `required` or `too_long`. */
export type FieldCode = 'required' | 'invalid_email' | 'too_short' | 'too_long' | 'invalid';

const fieldCodes: readonly string[] = [
  'required',
  'invalid_email',
  'too_short',
  'too_long',
  'invalid',
];

/**
 * Turns validation issues into the `fields` map of a `validation_failed` answer: the first
 * problem of every top-level field. Our Zod schemas use the field codes as their messages.
 */
export function fieldErrors(
  issues: readonly { path: string; message: string }[],
): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const { path, message } of issues) {
    const field = path.split('/').find(Boolean);
    if (!field || field in fields) continue;
    fields[field] = fieldCodes.includes(message) ? message : 'invalid';
  }
  return fields;
}
