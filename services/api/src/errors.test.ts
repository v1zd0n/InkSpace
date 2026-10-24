import { describe, expect, it } from 'vitest';

import { fieldErrors, HttpError, versionConflict } from './errors.js';

describe('fieldErrors', () => {
  it('keeps the first problem of every field', () => {
    expect(
      fieldErrors([
        { path: '/email', message: 'required' },
        { path: '/email', message: 'invalid_email' },
        { path: '/password', message: 'too_short' },
      ]),
    ).toEqual({ email: 'required', password: 'too_short' });
  });

  it('turns unknown messages into "invalid" and skips problems of the whole body', () => {
    expect(
      fieldErrors([
        { path: '/', message: 'Expected object' },
        { path: '/name/0', message: 'Something odd' },
      ]),
    ).toEqual({ name: 'invalid' });
  });
});

describe('HttpError', () => {
  it('puts code, message and extra data in the body', () => {
    expect(versionConflict('page', 3).body).toEqual({
      code: 'version_conflict',
      message: 'The page changed since baseVersion',
      currentVersion: 3,
    });
    expect(new HttpError(400, 'x', 'y').statusCode).toBe(400);
  });
});
