import { describe, expect, it } from 'vitest';

import { demoUserId } from '../mocks/demoAccount';
import { loginAsDemo } from '../test/renderApp';
import { mockSupabase } from '../test/server';
import { signUp } from './auth';
import {
  avatarUrl,
  deleteAccount,
  loadMyProfile,
  ProfileFailure,
  profileOf,
  publicProfile,
  removeAvatarFiles,
  savePreferences,
  saveProfile,
  uploadAvatar,
} from './profile';

describe('profiles', () => {
  it('loads and changes the signed-in profile', async () => {
    loginAsDemo();
    expect(await loadMyProfile()).toMatchObject({
      id: demoUserId,
      username: 'demo',
      displayName: 'Демо потребител',
      showOnline: true,
    });
    expect(await saveProfile({ bio: 'Рисувам.', showOnline: false })).toMatchObject({
      bio: 'Рисувам.',
      showOnline: false,
      username: 'demo',
    });
  });

  it('keeps the settings that follow the person', async () => {
    await signUp({
      name: 'Ана',
      username: 'ana',
      email: 'ana@primer.bg',
      password: 'dobra-parola',
    });
    await savePreferences({ language: 'en' });
    expect((await loadMyProfile())?.preferences).toEqual({ language: 'en' });
  });

  it('says what is wrong with a change', async () => {
    await signUp({
      name: 'Ана',
      username: 'ana',
      email: 'ana@primer.bg',
      password: 'dobra-parola',
    });
    loginAsDemo();
    await expect(saveProfile({ username: 'ana' })).rejects.toEqual(
      new ProfileFailure('usernameTaken'),
    );
    await expect(saveProfile({ displayName: ' ' })).rejects.toEqual(
      new ProfileFailure('nameInvalid'),
    );
  });

  it('keeps a picture in the own folder and shows it by its address', async () => {
    loginAsDemo();
    const path = await uploadAvatar(demoUserId, new Blob(['p'], { type: 'image/webp' }));
    expect(path).toMatch(new RegExp(`^${demoUserId}/avatar-.+\\.webp$`));
    expect(avatarUrl(path)).toMatch(/\/__supabase\/storage\/v1\/object\/public\/avatars\//);
    expect(avatarUrl(null)).toBeNull();
    await removeAvatarFiles([path]);
    expect(mockSupabase.state.files.size).toBe(0);
    await expect(
      uploadAvatar('someone-else', new Blob(['p'], { type: 'image/webp' })),
    ).rejects.toEqual(new ProfileFailure('pictureInvalid'));
  });

  it("finds someone's public profile by username, in any case", async () => {
    loginAsDemo();
    expect(await publicProfile('DEMO')).toEqual({
      id: demoUserId,
      username: 'demo',
      displayName: 'Демо потребител',
      bio: '',
      avatarPath: null,
      // How the signed-in person stands with them: here, it is the person themselves.
      relation: 'me',
    });
    expect(await publicProfile('nobody')).toBeNull();
  });

  it('deletes the account with its picture', async () => {
    loginAsDemo();
    const path = await uploadAvatar(demoUserId, new Blob(['p'], { type: 'image/webp' }));
    const profile = await saveProfile({ avatarPath: path });
    await deleteAccount(profile);
    expect(mockSupabase.state.files.size).toBe(0);
    expect(mockSupabase.state.users.has(demoUserId)).toBe(false);
    expect(await loadMyProfile()).toBeNull();
  });

  it('reads only answers that are profiles', () => {
    expect(profileOf(null)).toBeNull();
    expect(profileOf({ id: 'x' })).toBeNull();
  });
});
