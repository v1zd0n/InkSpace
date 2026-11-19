/**
 * The pictures of the five templates, bundled with the studio: painted scenes and cut-out
 * characters and objects, made with `pnpm --filter @ssb/agent art` (the prompts are in
 * docs/site-worlds.md). A new site gets its own copy of each picture it uses, in its media, so
 * the published site has them and they can be changed like any other picture.
 */
const files = import.meta.glob<string>('./templates/art/*.webp', {
  eager: true,
  import: 'default',
});

/** The address of each picture in the studio, by its id (the file name without .webp). */
export const templateArtUrls: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.webp'.length),
    url,
  ]),
);

/** A template picture as a file to upload. */
export async function templateArtFile(id: string): Promise<Blob> {
  const url = templateArtUrls[id];
  if (!url) throw new Error(`There is no template picture "${id}"`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The template picture "${id}" did not load`);
  return new Blob([await response.arrayBuffer()], { type: 'image/webp' });
}
