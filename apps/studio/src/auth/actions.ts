import { type ActionFunctionArgs, redirect } from 'react-router';

import { useEditorStore } from '../editor/editorStore';
import { paths } from '../paths';
import { safeRedirectPath } from '../session/safeRedirect';
import { useSessionStore } from '../session/sessionStore';
import { resetGitHub } from '../github/githubStore';
import { forgetGitHubToken } from '../supabase/github';
import {
  AuthFailure,
  changePassword,
  requestPasswordReset,
  signIn,
  signOut,
  signUp,
} from '../supabase/auth';
import { formText } from '../utils/formData';
import {
  type AuthErrorKey,
  type AuthField,
  fieldErrorKeys,
  hasErrors,
  limits,
  validateLogin,
  validateSignUp,
} from './validation';

/** What a login, registration or password form sends back to itself. */
export interface AuthFormResult {
  fieldErrors: Partial<Record<AuthField, AuthErrorKey>>;
  formError?: AuthErrorKey;
  /** Typed values to show again. Never contains the password. */
  values: { name?: string; username?: string; email: string };
  /** The form did what it asked for (the e-mail with the link went out, the password changed). */
  done?: boolean;
}

/** Explains what went wrong with Supabase Auth in words the form can show. */
function failure(error: unknown, values: AuthFormResult['values']): AuthFormResult {
  const problem = error instanceof AuthFailure ? error.problem : 'unexpected';
  switch (problem) {
    case 'invalidCredentials':
      return { fieldErrors: {}, formError: 'auth.errors.invalidCredentials', values };
    case 'emailTaken':
      return { fieldErrors: { email: 'auth.errors.emailTaken' }, values };
    case 'usernameTaken':
      return { fieldErrors: { username: 'auth.errors.usernameTaken' }, values };
    case 'weakPassword':
      return { fieldErrors: { password: 'auth.errors.weakPassword' }, values };
    case 'emailInvalid':
      return { fieldErrors: { email: 'auth.errors.emailInvalid' }, values };
    case 'tooManyAttempts':
      return { fieldErrors: {}, formError: 'auth.errors.tooManyAttempts', values };
    default:
      return { fieldErrors: {}, formError: 'auth.errors.unexpected', values };
  }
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
    useSessionStore.getState().setAccount(await signIn(credentials));
  } catch (error) {
    return failure(error, values);
  }
  redirectAfterLogin(request);
}

export async function registerAction({ request }: ActionFunctionArgs): Promise<AuthFormResult> {
  const form = await request.formData();
  const account = {
    name: formText(form, 'name').trim(),
    username: formText(form, 'username').trim().toLowerCase(),
    email: formText(form, 'email').trim(),
    password: formText(form, 'password'),
  };
  const values = { name: account.name, username: account.username, email: account.email };

  const errors = validateSignUp(account);
  if (hasErrors(errors)) return { fieldErrors: fieldErrorKeys(errors), values };

  try {
    useSessionStore.getState().setAccount(await signUp(account));
  } catch (error) {
    return failure(error, values);
  }
  redirectAfterLogin(request);
}

export async function logoutAction(): Promise<never> {
  forgetGitHubToken();
  resetGitHub();
  await signOut();
  useSessionStore.getState().setUser(null);
  useEditorStore.getState().closeProject();
  // Back to the start page, which offers to log in again.
  throw redirect(paths.home);
}

/** Sends the e-mail with a link to a new password; it never tells whether the account exists. */
export async function forgotPasswordAction({
  request,
}: ActionFunctionArgs): Promise<AuthFormResult> {
  const form = await request.formData();
  const email = formText(form, 'email').trim();
  const values = { email };
  const { email: emailError } = validateLogin({ email, password: '-' });
  if (emailError) return { fieldErrors: fieldErrorKeys({ email: emailError }), values };

  try {
    await requestPasswordReset(email, new URL(request.url).origin);
  } catch (error) {
    return failure(error, values);
  }
  return { fieldErrors: {}, values, done: true };
}

/** A new password, after the link of the e-mail has signed the person in. */
export async function resetPasswordAction({
  request,
}: ActionFunctionArgs): Promise<AuthFormResult> {
  const form = await request.formData();
  const password = formText(form, 'password');
  const values = { email: '' };
  if (!password) return { fieldErrors: { password: 'auth.errors.passwordRequired' }, values };
  if (password.length < limits.passwordMin) {
    return { fieldErrors: { password: 'auth.errors.passwordTooShort' }, values };
  }
  if (password.length > limits.passwordMax) {
    return { fieldErrors: { password: 'auth.errors.passwordTooLong' }, values };
  }

  try {
    await changePassword(password);
  } catch (error) {
    return failure(error, values);
  }
  return { fieldErrors: {}, values, done: true };
}
