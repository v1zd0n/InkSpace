/** A whole number from 0 to 359 that stays the same for the same file name. */
export function mediaHue(name: string): number {
  let hash = 7;
  for (const char of name) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 360;
  return hash;
}

/**
 * Stand-in picture for files under /media until the real storage exists (B4): a calm landscape
 * in a colour of its own for each file name. It has no text; the page gives each image its alt.
 * The dev server sends it (vite.config.ts): the preview iframe is sandboxed, so the mock service
 * worker never sees its requests.
 */
export function placeholderImage(name: string): string {
  const hue = mediaHue(name);
  const sky = `hsl(${hue} 70% 88%)`;
  const sun = `hsl(${(hue + 40) % 360} 90% 70%)`;
  const far = `hsl(${hue} 35% 62%)`;
  const near = `hsl(${hue} 40% 42%)`;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800">',
    `<rect width="1200" height="800" fill="${sky}"/>`,
    `<circle cx="880" cy="250" r="110" fill="${sun}"/>`,
    `<path d="M0 560 C220 420 420 470 600 540 S980 430 1200 500 V800 H0 Z" fill="${far}"/>`,
    `<path d="M0 660 C260 560 520 640 760 610 S1060 600 1200 640 V800 H0 Z" fill="${near}"/>`,
    '</svg>',
  ].join('');
}

/** The file name of a request under /media ("/maria.jpg?v=2" gives "maria.jpg"), or null. */
export function mediaFileName(url: string): string | null {
  const path = url.split(/[?#]/)[0] ?? '';
  const name = path.startsWith('/') ? path.slice(1) : path;
  if (!name || name.includes('/')) return null;
  try {
    return decodeURIComponent(name);
  } catch {
    return null;
  }
}
