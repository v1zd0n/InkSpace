import { fontFaceCss, fontFiles } from '@ssb/blocks';

/**
 * Where the studio finds each web font file: Vite serves (and bundles) the files of the
 * Fontsource packages. Every file listed by fontFiles() in @ssb/blocks must be here (a test
 * checks it), so adding a font there means adding its four files here.
 */
export const fontFileUrls: Readonly<Record<string, () => Promise<{ default: string }>>> = {
  '@fontsource/noto-sans/files/noto-sans-cyrillic-400-normal.woff2': () =>
    import('@fontsource/noto-sans/files/noto-sans-cyrillic-400-normal.woff2?url'),
  '@fontsource/noto-sans/files/noto-sans-cyrillic-700-normal.woff2': () =>
    import('@fontsource/noto-sans/files/noto-sans-cyrillic-700-normal.woff2?url'),
  '@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2': () =>
    import('@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff2?url'),
  '@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2': () =>
    import('@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff2?url'),
  '@fontsource/pt-sans/files/pt-sans-cyrillic-400-normal.woff2': () =>
    import('@fontsource/pt-sans/files/pt-sans-cyrillic-400-normal.woff2?url'),
  '@fontsource/pt-sans/files/pt-sans-cyrillic-700-normal.woff2': () =>
    import('@fontsource/pt-sans/files/pt-sans-cyrillic-700-normal.woff2?url'),
  '@fontsource/pt-sans/files/pt-sans-latin-400-normal.woff2': () =>
    import('@fontsource/pt-sans/files/pt-sans-latin-400-normal.woff2?url'),
  '@fontsource/pt-sans/files/pt-sans-latin-700-normal.woff2': () =>
    import('@fontsource/pt-sans/files/pt-sans-latin-700-normal.woff2?url'),
  '@fontsource/montserrat/files/montserrat-cyrillic-400-normal.woff2': () =>
    import('@fontsource/montserrat/files/montserrat-cyrillic-400-normal.woff2?url'),
  '@fontsource/montserrat/files/montserrat-cyrillic-700-normal.woff2': () =>
    import('@fontsource/montserrat/files/montserrat-cyrillic-700-normal.woff2?url'),
  '@fontsource/montserrat/files/montserrat-latin-400-normal.woff2': () =>
    import('@fontsource/montserrat/files/montserrat-latin-400-normal.woff2?url'),
  '@fontsource/montserrat/files/montserrat-latin-700-normal.woff2': () =>
    import('@fontsource/montserrat/files/montserrat-latin-700-normal.woff2?url'),
  '@fontsource/comfortaa/files/comfortaa-cyrillic-400-normal.woff2': () =>
    import('@fontsource/comfortaa/files/comfortaa-cyrillic-400-normal.woff2?url'),
  '@fontsource/comfortaa/files/comfortaa-cyrillic-700-normal.woff2': () =>
    import('@fontsource/comfortaa/files/comfortaa-cyrillic-700-normal.woff2?url'),
  '@fontsource/comfortaa/files/comfortaa-latin-400-normal.woff2': () =>
    import('@fontsource/comfortaa/files/comfortaa-latin-400-normal.woff2?url'),
  '@fontsource/comfortaa/files/comfortaa-latin-700-normal.woff2': () =>
    import('@fontsource/comfortaa/files/comfortaa-latin-700-normal.woff2?url'),
  '@fontsource/pt-serif/files/pt-serif-cyrillic-400-normal.woff2': () =>
    import('@fontsource/pt-serif/files/pt-serif-cyrillic-400-normal.woff2?url'),
  '@fontsource/pt-serif/files/pt-serif-cyrillic-700-normal.woff2': () =>
    import('@fontsource/pt-serif/files/pt-serif-cyrillic-700-normal.woff2?url'),
  '@fontsource/pt-serif/files/pt-serif-latin-400-normal.woff2': () =>
    import('@fontsource/pt-serif/files/pt-serif-latin-400-normal.woff2?url'),
  '@fontsource/pt-serif/files/pt-serif-latin-700-normal.woff2': () =>
    import('@fontsource/pt-serif/files/pt-serif-latin-700-normal.woff2?url'),
  '@fontsource/lora/files/lora-cyrillic-400-normal.woff2': () =>
    import('@fontsource/lora/files/lora-cyrillic-400-normal.woff2?url'),
  '@fontsource/lora/files/lora-cyrillic-700-normal.woff2': () =>
    import('@fontsource/lora/files/lora-cyrillic-700-normal.woff2?url'),
  '@fontsource/lora/files/lora-latin-400-normal.woff2': () =>
    import('@fontsource/lora/files/lora-latin-400-normal.woff2?url'),
  '@fontsource/lora/files/lora-latin-700-normal.woff2': () =>
    import('@fontsource/lora/files/lora-latin-700-normal.woff2?url'),
};

/** Turns file bytes into a data: URL, so the sandboxed preview can use them without CORS. */
export function toDataUrl(bytes: ArrayBuffer, type = 'font/woff2'): string {
  const view = new Uint8Array(bytes);
  let binary = '';
  // In chunks: String.fromCharCode cannot take a whole font file at once.
  for (let start = 0; start < view.length; start += 0x8000) {
    binary += String.fromCharCode(...view.subarray(start, start + 0x8000));
  }
  return `data:${type};base64,${btoa(binary)}`;
}

const cache = new Map<string, Promise<string | undefined>>();

/** The data: URL of one font file, loaded once per session; undefined when it cannot load. */
export function fontDataUrl(path: string): Promise<string | undefined> {
  const cached = cache.get(path);
  if (cached) return cached;
  const load = fontFileUrls[path];
  const result = load
    ? load()
        .then(({ default: url }) => fetch(url))
        .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error())))
        .then((bytes) => toDataUrl(bytes))
        .catch(() => {
          // Without the file the browser uses the fallback fonts; try again next time.
          cache.delete(path);
          return undefined;
        })
    : Promise.resolve(undefined);
  cache.set(path, result);
  return result;
}

/**
 * @font-face rules for the preview: the files of the given fonts as data: URLs. System fonts
 * need none, so a theme with system fonts loads nothing.
 */
export async function previewFontCss(
  fontIds: readonly string[],
  dataUrl: (path: string) => Promise<string | undefined> = fontDataUrl,
): Promise<string> {
  const files = fontFiles(fontIds);
  const urls = new Map(
    await Promise.all(files.map(async (file) => [file.path, await dataUrl(file.path)] as const)),
  );
  return fontFaceCss(fontIds, (file) => urls.get(file.path));
}
