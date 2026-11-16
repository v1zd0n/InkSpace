import { announce } from '@ssb/a11y';
import { type ActionFunctionArgs, redirect } from 'react-router';

import { deleteMyData } from '../api/auth';
import { type AuthErrorKey, checkUsername, fieldErrorKey, limits } from '../auth/validation';
import { useEditorStore } from '../editor/editorStore';
import { i18n } from '../i18n';
import type bg from '../i18n/locales/bg.json';
import { paths } from '../paths';
import { ensureSession } from '../session/session';
import { useSessionStore } from '../session/sessionStore';
import { AuthFailure, changePassword } from '../supabase/auth';
import {
  deleteAccount,
  loadMyProfile,
  ProfileFailure,
  type ProfileProblem,
  removeAvatarFiles,
  saveProfile,
  uploadAvatar,
} from '../supabase/profile';
import { formText } from '../utils/formData';
import { avatarPicture } from './avatarPicture';

/** Translation key of a message of the profile page. */
export type ProfileErrorKey = `profile.errors.${keyof (typeof bg)['profile']['errors']}`;

export type ProfileIntent = 'details' | 'picture' | 'remove-picture' | 'password' | 'delete';
export type ProfileField = 'name' | 'username' | 'bio' | 'picture' | 'password' | 'confirm';

/** What a form of the profile page sends back to itself. */
export interface ProfileFormResult {
  intent: ProfileIntent;
  ok: boolean;
  fieldErrors?: Partial<Record<ProfileField, ProfileErrorKey | AuthErrorKey>>;
  formError?: ProfileErrorKey;
}

export const bioMax = 160;
export const nameMax = 60;

/** The page needs the profile; it is asked for again when the session has none yet. */
export async function profileLoader() {
  await ensureSession();
  if (!useSessionStore.getState().profile) {
    const profile = await loadMyProfile();
    if (profile) useSessionStore.getState().setProfile(profile);
  }
  return null;
}

/** Where a problem of saving is shown: under its field, or for the whole form. */
function problemResult(intent: ProfileIntent, problem: ProfileProblem): ProfileFormResult {
  switch (problem) {
    case 'usernameTaken':
      return { intent, ok: false, fieldErrors: { username: 'auth.errors.usernameTaken' } };
    case 'usernameInvalid':
      return { intent, ok: false, fieldErrors: { username: 'auth.errors.usernameInvalid' } };
    case 'nameInvalid':
      return { intent, ok: false, fieldErrors: { name: 'profile.errors.nameRequired' } };
    case 'bioTooLong':
      return { intent, ok: false, fieldErrors: { bio: 'profile.errors.bioTooLong' } };
    case 'pictureInvalid':
      return { intent, ok: false, fieldErrors: { picture: 'profile.errors.pictureInvalid' } };
    default:
      return { intent, ok: false, formError: 'profile.errors.unexpected' };
  }
}

function failed(intent: ProfileIntent, error: unknown): ProfileFormResult {
  if (error instanceof ProfileFailure) return problemResult(intent, error.problem);
  if (error instanceof AuthFailure && error.problem === 'weakPassword') {
    return { intent, ok: false, fieldErrors: { password: 'auth.errors.weakPassword' } };
  }
  return { intent, ok: false, formError: 'profile.errors.unexpected' };
}

const intents: readonly string[] = ['details', 'picture', 'remove-picture', 'password', 'delete'];

export async function profileAction({ request }: ActionFunctionArgs): Promise<ProfileFormResult> {
  const form = await request.formData();
  const named = formText(form, 'intent');
  const intent: ProfileIntent = intents.includes(named) ? (named as ProfileIntent) : 'details';
  const { user, profile, setProfile } = useSessionStore.getState();
  if (!user || !profile) return { intent, ok: false, formError: 'profile.errors.unexpected' };

  try {
    switch (intent) {
      case 'details': {
        const name = formText(form, 'name').trim();
        const username = formText(form, 'username').trim().toLowerCase();
        const bio = formText(form, 'bio').trim();
        const fieldErrors: ProfileFormResult['fieldErrors'] = {};
        if (!name) fieldErrors.name = 'profile.errors.nameRequired';
        else if (name.length > nameMax) fieldErrors.name = 'profile.errors.nameTooLong';
        const usernameError = checkUsername(username);
        if (usernameError) fieldErrors.username = fieldErrorKey('username', usernameError);
        if (bio.length > bioMax) fieldErrors.bio = 'profile.errors.bioTooLong';
        if (Object.keys(fieldErrors).length) return { intent, ok: false, fieldErrors };
        setProfile(
          await saveProfile({
            displayName: name,
            username,
            bio,
            showOnline: form.get('showOnline') === 'on',
          }),
        );
        return { intent, ok: true };
      }
      case 'picture': {
        const chosen = form.get('picture');
        if (!(chosen instanceof Blob) || chosen.size === 0) {
          return { intent, ok: false, fieldErrors: { picture: 'profile.errors.pictureMissing' } };
        }
        const picture = await avatarPicture(chosen);
        if (!picture) {
          return { intent, ok: false, fieldErrors: { picture: 'profile.errors.pictureInvalid' } };
        }
        const path = await uploadAvatar(user.id, picture);
        const old = profile.avatarPath;
        setProfile(await saveProfile({ avatarPath: path }));
        if (old) await removeAvatarFiles([old]);
        return { intent, ok: true };
      }
      case 'remove-picture': {
        const old = profile.avatarPath;
        setProfile(await saveProfile({ clearAvatar: true }));
        if (old) await removeAvatarFiles([old]);
        return { intent, ok: true };
      }
      case 'password': {
        const password = formText(form, 'password');
        if (password.length < limits.passwordMin) {
          return { intent, ok: false, fieldErrors: { password: 'auth.errors.passwordTooShort' } };
        }
        if (password.length > limits.passwordMax) {
          return { intent, ok: false, fieldErrors: { password: 'auth.errors.passwordTooLong' } };
        }
        await changePassword(password);
        return { intent, ok: true };
      }
      case 'delete': {
        if (formText(form, 'confirm').trim().toLowerCase() !== profile.username) {
          return { intent, ok: false, fieldErrors: { confirm: 'profile.errors.confirmMismatch' } };
        }
        // Our server first: if that fails, the account stays, so nothing is left behind.
        await deleteMyData();
        await deleteAccount(profile);
        useSessionStore.getState().setAccount(null);
        useEditorStore.getState().closeProject();
        announce(i18n.t('profile.delete.done'));
        throw redirect(paths.home);
      }
    }
  } catch (error) {
    if (error instanceof Response) throw error;
    return failed(intent, error);
  }
}
