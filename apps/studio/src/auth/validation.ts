import type bg from '../i18n/locales/bg.json';

/**
 * Form checks for login and registration. The codes match the `fields` codes the API
 * returns for `validation_failed` (docs/api/openapi.yaml), so both show the same messages.
 */
export type FieldErrorCode =
  'required' | 'invalid_email' | 'too_short' | 'too_long' | 'invalid_username' | 'taken';
export type AuthField = 'name' | 'username' | 'email' | 'password';
export type FieldErrors<Field extends AuthField = AuthField> = Partial<
  Record<Field, FieldErrorCode>
>;

/** Translation key of an error message on the login and registration forms. */
export type AuthErrorKey = `auth.errors.${keyof (typeof bg)['auth']['errors']}`;

export interface LoginValues {
  email: string;
  password: string;
}

export interface RegistrationValues extends LoginValues {
  name: string;
}

/** A new account of the studio: with the username friends find it by. */
export interface SignUpValues extends RegistrationValues {
  username: string;
}

export const limits = {
  nameMax: 100,
  usernameMin: 3,
  usernameMax: 20,
  emailMax: 254,
  passwordMin: 8,
  passwordMax: 200,
} as const;

/** What a username may hold (as in the database): small Latin letters, digits, _ and . */
const usernameCharacters = /^[a-z0-9_.]+$/;

// Deliberately simple: something@something.something. The API has the final say.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkEmail(email: string): FieldErrorCode | undefined {
  const value = email.trim();
  if (!value) return 'required';
  if (value.length > limits.emailMax) return 'too_long';
  if (!emailPattern.test(value)) return 'invalid_email';
  return undefined;
}

export function validateLogin({ email, password }: LoginValues): FieldErrors<'email' | 'password'> {
  const errors: FieldErrors<'email' | 'password'> = {};
  const emailError = checkEmail(email);
  if (emailError) errors.email = emailError;
  if (!password) errors.password = 'required';
  return errors;
}

export function validateRegistration({ name, email, password }: RegistrationValues): FieldErrors {
  const errors: FieldErrors = {};

  if (!name.trim()) errors.name = 'required';
  else if (name.trim().length > limits.nameMax) errors.name = 'too_long';

  const emailError = checkEmail(email);
  if (emailError) errors.email = emailError;

  if (!password) errors.password = 'required';
  else if (password.length < limits.passwordMin) errors.password = 'too_short';
  else if (password.length > limits.passwordMax) errors.password = 'too_long';

  return errors;
}

/** The problem with a username, if any (it is compared in small letters). */
export function checkUsername(username: string): FieldErrorCode | undefined {
  const value = username.trim().toLowerCase();
  if (!value) return 'required';
  if (!usernameCharacters.test(value)) return 'invalid_username';
  if (value.length < limits.usernameMin) return 'too_short';
  if (value.length > limits.usernameMax) return 'too_long';
  return undefined;
}

export function validateSignUp(values: SignUpValues): FieldErrors {
  const errors = validateRegistration(values);
  const usernameError = checkUsername(values.username);
  if (usernameError) errors.username = usernameError;
  return errors;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.keys(errors).length > 0;
}

const errorKeys: Record<AuthField, Partial<Record<FieldErrorCode, AuthErrorKey>>> = {
  name: { required: 'auth.errors.nameRequired', too_long: 'auth.errors.nameTooLong' },
  username: {
    required: 'auth.errors.usernameRequired',
    invalid_username: 'auth.errors.usernameInvalid',
    too_short: 'auth.errors.usernameTooShort',
    too_long: 'auth.errors.usernameTooLong',
    taken: 'auth.errors.usernameTaken',
  },
  email: {
    required: 'auth.errors.emailRequired',
    invalid_email: 'auth.errors.emailInvalid',
    too_long: 'auth.errors.emailTooLong',
    taken: 'auth.errors.emailTaken',
  },
  password: {
    required: 'auth.errors.passwordRequired',
    too_short: 'auth.errors.passwordTooShort',
    too_long: 'auth.errors.passwordTooLong',
  },
};

/** The translation key of the message shown under a field. */
export function fieldErrorKey(field: AuthField, code: FieldErrorCode): AuthErrorKey {
  return errorKeys[field][code] ?? 'auth.errors.unexpected';
}

/** Translation keys for all field errors, ready to show in a form. */
export function fieldErrorKeys(errors: FieldErrors): Partial<Record<AuthField, AuthErrorKey>> {
  const keys: Partial<Record<AuthField, AuthErrorKey>> = {};
  for (const [field, code] of Object.entries(errors) as [AuthField, FieldErrorCode][]) {
    keys[field] = fieldErrorKey(field, code);
  }
  return keys;
}

const fieldCodes: readonly string[] = [
  'required',
  'invalid_email',
  'too_short',
  'too_long',
  'invalid_username',
  'taken',
];

function isAuthField(value: string): value is AuthField {
  return value in errorKeys;
}

function isFieldErrorCode(value: string): value is FieldErrorCode {
  return fieldCodes.includes(value);
}

/** Turns the API's `fields` map into form errors, ignoring fields and codes the form does not know. */
export function fieldErrorsFromApi(
  fields: Readonly<Record<string, string>> | undefined,
): FieldErrors {
  const errors: FieldErrors = {};
  for (const [field, code] of Object.entries(fields ?? {})) {
    if (isAuthField(field) && isFieldErrorCode(code)) errors[field] = code;
  }
  return errors;
}
