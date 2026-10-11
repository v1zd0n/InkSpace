import { type ActionFunctionArgs, redirect } from 'react-router';

import { login, logout, register } from '../api/auth';
import { ApiError } from '../api/client';
import { useEditorStore } from '../editor/editorStore';
import { paths } from '../paths';
import { safeRedirectPath } from '../session/safeRedirect';
import { useSessionStore } from '../session/sessionStore';
import { formText } from '../utils/formData';
import {
  type AuthErrorKey,
  type AuthField,
  fieldErrorKeys,
  fieldErrorsFromApi,
  hasErrors,
  validateLogin,
  validateRegistration,
} from './validation';

/** What a failed login or registration sends back to its form. */
export interface AuthFormResult {
  fieldErrors: Partial<Record<AuthField, AuthErrorKey>>;
  formError?: AuthErrorKey;
  /** Typed values to show again. Never contains the password. */
  values: { name?: string; email: string };
}

/** Explains a failed API call in words the form can show. */
function failure(error: unknown, values: AuthFormResult['values']): AuthFormResult {
  if (error instanceof ApiError) {
    if (error.code === 'invalid_credentials') {
      return { fieldErrors: {}, formError: 'auth.errors.invalidCredentials', values };
    }
    if (error.code === 'email_taken') {
      return { fieldErrors: { email: 'auth.errors.emailTaken' }, values };
    }
    const fields = fieldErrorsFromApi(error.fields);
    if (hasErrors(fields)) return { fieldErrors: fieldErrorKeys(fields), values };
  }
  return { fieldErrors: {}, formError: 'auth.errors.unexpected', values };
}

/** Goes to the page the user wanted before logging in, or to the project list. */
function redirectAfterLogin(request: Request): never {
  throw redirect(safeRedirectPath(new URL(request.url).searchParams.get('redirectTo')));
}

export async function loginAction({ request }: ActionFunctionArgs): Promise<AuthFormResult> {
  const form = await request.formData();
  const credentials = {
    email: formText(form, 'email').trim(),
    password: formText(form, 'password'),
  };
  const values = { email: credentials.email };

  const errors = validateLogin(credentials);
  if (hasErrors(errors)) return { fieldErrors: fieldErrorKeys(errors), values };

  try {
    useSessionStore.getState().setUser(await login(credentials));
  } catch (error) {
    return failure(error, values);
  }
  redirectAfterLogin(request);
}

export async function registerAction({ request }: ActionFunctionArgs): Promise<AuthFormResult> {
  const form = await request.formData();
  const account = {
    name: formText(form, 'name').trim(),
    email: formText(form, 'email').trim(),
    password: formText(form, 'password'),
  };
  const values = { name: account.name, email: account.email };

  const errors = validateRegistration(account);
  if (hasErrors(errors)) return { fieldErrors: fieldErrorKeys(errors), values };

  try {
    useSessionStore.getState().setUser(await register(account));
  } catch (error) {
    return failure(error, values);
  }
  redirectAfterLogin(request);
}

export async function logoutAction(): Promise<never> {
  await logout();
  useSessionStore.getState().setUser(null);
  useEditorStore.getState().closeProject();
  // Back to the start page, which offers to log in again.
  throw redirect(paths.home);
}
