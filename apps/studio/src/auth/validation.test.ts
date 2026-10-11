import { describe, expect, it } from 'vitest';

import {
  fieldErrorKey,
  fieldErrorKeys,
  fieldErrorsFromApi,
  hasErrors,
  validateLogin,
  validateRegistration,
} from './validation';

describe('validateLogin', () => {
  it('accepts a valid email and any non-empty password', () => {
    expect(validateLogin({ email: 'ana@primer.bg', password: 'x' })).toEqual({});
  });

  it('requires both fields', () => {
    expect(validateLogin({ email: ' ', password: '' })).toEqual({
      email: 'required',
      password: 'required',
    });
  });

  it('rejects an email without @ or domain', () => {
    expect(validateLogin({ email: 'ana', password: 'x' }).email).toBe('invalid_email');
    expect(validateLogin({ email: 'ana@primer', password: 'x' }).email).toBe('invalid_email');
  });
});

describe('validateRegistration', () => {
  const valid = { name: 'Ана', email: 'ana@primer.bg', password: '12345678' };

  it('accepts valid input', () => {
    expect(validateRegistration(valid)).toEqual({});
  });

  it('requires a name and limits its length', () => {
    expect(validateRegistration({ ...valid, name: '  ' }).name).toBe('required');
    expect(validateRegistration({ ...valid, name: 'а'.repeat(101) }).name).toBe('too_long');
  });

  it('needs a password of 8 to 200 characters', () => {
    expect(validateRegistration({ ...valid, password: '' }).password).toBe('required');
    expect(validateRegistration({ ...valid, password: '1234567' }).password).toBe('too_short');
    expect(validateRegistration({ ...valid, password: 'x'.repeat(201) }).password).toBe('too_long');
  });

  it('limits the email length', () => {
    const email = `${'a'.repeat(250)}@b.bg`;
    expect(validateRegistration({ ...valid, email }).email).toBe('too_long');
  });
});

describe('hasErrors', () => {
  it('tells whether any field has an error', () => {
    expect(hasErrors({})).toBe(false);
    expect(hasErrors({ email: 'required' })).toBe(true);
  });
});

describe('fieldErrorKey', () => {
  it('maps every field error to a translation key', () => {
    expect(fieldErrorKey('name', 'required')).toBe('auth.errors.nameRequired');
    expect(fieldErrorKey('email', 'invalid_email')).toBe('auth.errors.emailInvalid');
    expect(fieldErrorKey('password', 'too_short')).toBe('auth.errors.passwordTooShort');
  });

  it('falls back to a general message for combinations that cannot happen', () => {
    expect(fieldErrorKey('name', 'invalid_email')).toBe('auth.errors.unexpected');
  });
});

describe('fieldErrorKeys', () => {
  it('turns all field errors into translation keys', () => {
    expect(fieldErrorKeys({ email: 'required', password: 'too_short' })).toEqual({
      email: 'auth.errors.emailRequired',
      password: 'auth.errors.passwordTooShort',
    });
  });
});

describe('fieldErrorsFromApi', () => {
  it('keeps known fields and codes and drops the rest', () => {
    expect(
      fieldErrorsFromApi({ email: 'invalid_email', password: 'weird_code', avatar: 'required' }),
    ).toEqual({ email: 'invalid_email' });
    expect(fieldErrorsFromApi(undefined)).toEqual({});
  });
});
