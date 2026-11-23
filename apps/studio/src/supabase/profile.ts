import { z } from 'zod';

import { supabase } from './client';
import { type Relation, relations } from './friends';
import { forgetGitHubToken } from './github';

/**
 * Profiles (supabase/migrations/…_profiles.sql): the signed-in person's own, with its settings,
 * and other people's public ones. Answers are checked before the studio trusts them; problems
 * come back as a `problem` the pages turn into words.
 */

const ownProfileSchema = z.object({
  id: z.string(),
  username: z.string(),
  display_name: z.string(),
  bio: z.string(),
  avatar_path: z.string().nullable(),
  show_online: z.boolean(),
  preferences: z.record(z.string(), z.unknown()),
});

const publicProfileSchema = ownProfileSchema
  .pick({ id: true, username: true, display_name: true, bio: true, avatar_path: true })
  .extend({ relation: z.enum(relations).optional() });

/** Someone as everybody sees them. */
export interface PublicProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarPath: string | null;
  /** How the signed-in person stands with them (on someone's public profile). */
  relation?: Relation;
}

/** The signed-in person's own profile, with what only they see. */
export interface Profile extends PublicProfile {
  showOnline: boolean;
  /** Settings that follow the person to every device (the display modes, the language). */
  preferences: Record<string, unknown>;
}

export type ProfileProblem =
  | 'usernameTaken'
  | 'usernameInvalid'
  | 'nameInvalid'
  | 'bioTooLong'
  | 'pictureInvalid'
  | 'notSignedIn'
  | 'unexpected';

export class ProfileFailure extends Error {
  constructor(readonly problem: ProfileProblem) {
    super(problem);
  }
}

/** The problem behind an error of a database function (its code is the message). */
function problemOf(error: { code?: string; message?: string } | null): ProfileProblem {
  if (error?.code === '42501') return 'notSignedIn';
  switch (error?.message) {
    case 'username_taken':
      return 'usernameTaken';
    case 'invalid_username':
      return 'usernameInvalid';
    case 'invalid_display_name':
      return 'nameInvalid';
    case 'invalid_bio':
      return 'bioTooLong';
    case 'invalid_avatar':
      return 'pictureInvalid';
    case 'not_signed_in':
      return 'notSignedIn';
    default:
      return 'unexpected';
  }
}

function publicOf(data: z.infer<typeof publicProfileSchema>): PublicProfile {
  return {
    id: data.id,
    username: data.username,
    displayName: data.display_name,
    bio: data.bio,
    avatarPath: data.avatar_path,
    ...(data.relation ? { relation: data.relation } : {}),
  };
}

/** The profile in an answer of `my_profile`, or null when it is not one. */
export function profileOf(data: unknown): Profile | null {
  const parsed = ownProfileSchema.safeParse(data);
  if (!parsed.success) return null;
  return {
    ...publicOf(parsed.data),
    showOnline: parsed.data.show_online,
    preferences: parsed.data.preferences,
  };
}

/** The signed-in person's profile (null when signed out, or before the database has it). */
export async function loadMyProfile(): Promise<Profile | null> {
  const { data, error } = await supabase().rpc('my_profile');
  return error ? null : profileOf(data);
}

export interface ProfileChanges {
  displayName?: string;
  username?: string;
  bio?: string;
  showOnline?: boolean;
  /** A new picture already uploaded to the person's folder. */
  avatarPath?: string;
  /** No picture any more. */
  clearAvatar?: boolean;
}

/** Saves what changed and gives the profile as it is now. */
export async function saveProfile(changes: ProfileChanges): Promise<Profile> {
  const { data, error } = await supabase().rpc('update_my_profile', {
    new_display_name: changes.displayName ?? null,
    new_username: changes.username ?? null,
    new_bio: changes.bio ?? null,
    new_avatar_path: changes.avatarPath ?? null,
    clear_avatar: changes.clearAvatar ?? false,
    new_show_online: changes.showOnline ?? null,
  });
  const profile = error ? null : profileOf(data);
  if (!profile) throw new ProfileFailure(problemOf(error));
  return profile;
}

/** Keeps the settings that follow the person to every device. */
export async function savePreferences(preferences: Record<string, unknown>): Promise<void> {
  const { error } = await supabase().rpc('save_my_preferences', { new_preferences: preferences });
  if (error) throw new ProfileFailure(problemOf(error));
}

/** Someone's public profile by username, or null when there is none. */
export async function publicProfile(username: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase().rpc('profile_by_username', { wanted: username });
  if (error) throw new ProfileFailure(problemOf(error));
  const parsed = publicProfileSchema.safeParse(data);
  return parsed.success ? publicOf(parsed.data) : null;
}

const avatars = () => supabase().storage.from('avatars');

/** Puts a new picture in the person's folder; a new name each time, so no old copy is shown. */
export async function uploadAvatar(userId: string, picture: Blob): Promise<string> {
  const path = `${userId}/avatar-${Date.now().toString(36)}.webp`;
  const { error } = await avatars().upload(path, picture, {
    contentType: picture.type || 'image/webp',
    upsert: false,
  });
  if (error) throw new ProfileFailure('pictureInvalid');
  return path;
}

/** Removes pictures of the person that are no longer used. */
export async function removeAvatarFiles(paths: string[]): Promise<void> {
  if (paths.length > 0) await avatars().remove(paths);
}

/** The address of a picture of the avatars bucket, or null for none. */
export function avatarUrl(path: string | null): string | null {
  return path ? avatars().getPublicUrl(path).data.publicUrl : null;
}

/** Deletes the account: its picture first, then the account with everything of it. */
export async function deleteAccount(profile: Profile): Promise<void> {
  if (profile.avatarPath) await removeAvatarFiles([profile.avatarPath]);
  const { error } = await supabase().rpc('delete_my_account');
  if (error) throw new ProfileFailure(problemOf(error));
  forgetGitHubToken();
  await supabase().auth.signOut();
}
