import { useEffect } from 'react';

import { useDisplayStore } from '../display/displayStore';
import { displayPreferencesSchema } from '../display/preferences';
import { i18n, isLanguage, setLanguage } from '../i18n';
import { useSessionStore } from '../session/sessionStore';
import { type Profile, savePreferences } from '../supabase/profile';

/** What follows the person to every device: the display modes and the language. */
export function preferencesNow(): Record<string, unknown> {
  return { display: useDisplayStore.getState().preferences, language: i18n.language };
}

/**
 * Brings the person's settings to this device and keeps them in the profile: the saved ones
 * win when they sign in here, and a change is saved a moment later (one save for several quick
 * changes). A profile without saved settings gets this device's. Returns the way to stop.
 */
export function syncPreferences(
  profile: Profile,
  save: (preferences: Record<string, unknown>) => Promise<void> = savePreferences,
  delay = 1500,
): () => void {
  const display = displayPreferencesSchema.safeParse(profile.preferences.display);
  if (display.success) useDisplayStore.getState().change(display.data);
  const language = profile.preferences.language;
  if (isLanguage(language) && language !== i18n.language) void setLanguage(language);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = JSON.stringify({
    display: display.success ? display.data : null,
    language: isLanguage(language) ? language : null,
  });
  const queue = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const now = preferencesNow();
      const text = JSON.stringify(now);
      if (text === last) return;
      last = text;
      // A setting that could not be saved stays on this device; the next change tries again.
      save(now).catch(() => {
        last = '';
      });
    }, delay);
  };

  const unsubscribe = useDisplayStore.subscribe(queue);
  i18n.on('languageChanged', queue);
  if (!display.success || !isLanguage(language)) queue();
  return () => {
    clearTimeout(timer);
    unsubscribe();
    i18n.off('languageChanged', queue);
  };
}

/** Keeps the signed-in person's settings in their profile while the studio is open. */
export function usePreferenceSync(): void {
  const profileId = useSessionStore((state) => state.profile?.id);
  useEffect(() => {
    const profile = useSessionStore.getState().profile;
    if (!profileId || !profile) return undefined;
    return syncPreferences(profile);
  }, [profileId]);
}
