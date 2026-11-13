import { escapeHtml, fontById } from '@ssb/blocks';
import type { Site } from '@ssb/schema';

/** Relative luminance of a #rrggbb colour (WCAG 2.2). */
function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The contrast of two #rrggbb colours, from 1 to 21. */
export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light! + 0.05) / (dark! + 0.05);
}

/** The first letter or digit of the site's name, in capitals ("моят блог" → "М"). */
export function siteInitial(site: Site): string {
  const first = site.settings.name.match(/[\p{L}\p{N}]/u)?.[0];
  return first ? first.toLocaleUpperCase(site.settings.language) : '•';
}

/** White or the theme's text colour on the primary colour: whichever reads better. */
export function initialColour(site: Site): string {
  const { primary, text } = site.tokens.colors;
  return contrast('#ffffff', primary) >= contrast(text, primary) ? '#ffffff' : text;
}

/**
 * The icon of a site that has none of its own: the first letter of its name on the primary
 * colour of its theme, in the heading font, so every site has its own icon in the tabs.
 */
export function siteIconSvg(site: Site): string {
  const font = escapeHtml(fontById(site.tokens.fonts.heading).family);
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">',
    `<rect width="64" height="64" rx="14" fill="${site.tokens.colors.primary}"/>`,
    `<text x="32" y="44" text-anchor="middle" font-family="${font}"`,
    ` font-size="36" font-weight="700" fill="${initialColour(site)}">`,
    escapeHtml(siteInitial(site)),
    '</text></svg>',
  ].join('');
}

/** The site's own icon (`/media/…`), or the made one at /favicon.svg. */
export function iconHref(icon?: string): string {
  return icon ? `/media/${icon}` : '/favicon.svg';
}

/** A small manifest, so a phone that adds the site to its home screen shows its name and icon. */
export function siteManifest(site: Site, icon?: string): string {
  return `${JSON.stringify(
    {
      name: site.settings.name,
      short_name: site.settings.name.slice(0, 24),
      lang: site.settings.language,
      start_url: '/',
      display: 'browser',
      background_color: site.tokens.colors.background,
      theme_color: site.tokens.colors.primary,
      icons: [{ src: iconHref(icon), sizes: 'any', ...(icon ? {} : { type: 'image/svg+xml' }) }],
    },
    null,
    2,
  )}\n`;
}

/** The tags of every page that point to the icon and the manifest. */
export function iconHead(site: Site, icon?: string): string {
  const type = icon ? '' : ' type="image/svg+xml"';
  return [
    `<link rel="icon" href="${escapeHtml(iconHref(icon))}"${type}>`,
    `<link rel="apple-touch-icon" href="${escapeHtml(iconHref(icon))}">`,
    '<link rel="manifest" href="/site.webmanifest">',
    `<meta name="theme-color" content="${site.tokens.colors.primary}">`,
  ].join('\n');
}
