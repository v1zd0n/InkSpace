const htmlEscapes: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Makes user text safe inside HTML text and attribute values. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => htmlEscapes[char] ?? char);
}

const allowedSchemes = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/**
 * Returns the URL when it is safe in a link or an image: http(s), mailto, tel, a path on the site
 * or an #anchor. Returns null for javascript:, data: and the like, and for protocol-relative
 * URLs (//host), which would leave the site.
 */
export function safeUrl(value: string): string | null {
  const url = value.trim();
  if (!url || url.startsWith('//')) return null;

  // Browsers ignore tabs, newlines and other control characters inside a scheme ("java\tscript:").
  const compact = url.replace(/[\p{Cc}\s]/gu, '').toLowerCase();
  const scheme = /^([a-z][a-z0-9+.-]*):/.exec(compact)?.[1];
  if (scheme === undefined) return url;
  return allowedSchemes.has(`${scheme}:`) ? url : null;
}
