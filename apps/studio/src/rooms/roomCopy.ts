import { type Page, pageSchema, siteSettingsSchema, tokensSchema } from '@ssb/schema';

import type { SiteData } from '../api/pages';
import type { Room } from '../supabase/rooms';

/**
 * The owner's page and site as the room keeps them for its guests, checked (they come from the
 * owner's browser): null when the room has none, or what it has is not a page.
 */
export function roomCopy(room: Pick<Room, 'page' | 'site'>): { page: Page; site: SiteData } | null {
  const page = pageSchema.safeParse(room.page);
  if (!page.success || typeof room.site !== 'object' || room.site === null) return null;
  const site = room.site as Partial<SiteData>;
  const settings = siteSettingsSchema.safeParse(site.settings);
  const tokens = tokensSchema.safeParse(site.tokens);
  if (!settings.success || !tokens.success) return null;
  return {
    page: page.data,
    site: {
      settings: settings.data,
      tokens: tokens.data,
      pages: Array.isArray(site.pages) ? site.pages : [],
    },
  };
}
