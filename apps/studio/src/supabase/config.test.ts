import { describe, expect, it } from 'vitest';

import { supabaseSettings } from './config';

const origin = 'http://localhost:5173';
const project = {
  VITE_SUPABASE_URL: 'https://project.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_key',
};

describe('supabaseSettings', () => {
  it('uses the real project when .env names it', () => {
    expect(supabaseSettings({ ...project, MODE: 'development' }, origin)).toEqual({
      url: 'https://project.supabase.co',
      key: 'sb_publishable_key',
      standIn: false,
      storageKey: 'ssb.supabase',
    });
  });

  it('uses the stand-in in tests, in the e2e tests and without keys', () => {
    const standIn = {
      url: 'http://localhost:5173/__supabase',
      key: 'sb_publishable_stand_in',
      standIn: true,
      storageKey: 'ssb.supabase.stand-in',
    };
    expect(supabaseSettings({ ...project, MODE: 'test' }, origin)).toEqual(standIn);
    expect(supabaseSettings({ ...project, VITE_SUPABASE_MOCK: '1' }, origin)).toEqual(standIn);
    expect(supabaseSettings({ VITE_SUPABASE_URL: ' ', MODE: 'development' }, origin)).toEqual(
      standIn,
    );
    expect(supabaseSettings({}, origin)).toEqual(standIn);
  });
});
