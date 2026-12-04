import type { SiteFiles } from './types.js';

/** How a file gets back to the site's root: `''` files give "./", `a/b/` files "../../". */
function rootOf(path: string): string {
  const depth = path.split('/').length - 1;
  return depth === 0 ? './' : '../'.repeat(depth);
}

/** An address from the site's root ("/za-nas/") from the place `root` leads to; others unchanged. */
function moved(address: string, root: string): string {
  if (!address.startsWith('/') || address.startsWith('//')) return address;
  return `${root}${address.slice(1)}`;
}

/** The addresses of an HTML file from the site's root, as addresses from `root`. */
export function relativeHtml(html: string, root: string): string {
  return html
    .replace(
      /(\s(?:href|src|poster)=)"([^"]*)"/g,
      (_all, name: string, address: string) => `${name}"${moved(address, root)}"`,
    )
    .replace(/(\ssrcset=)"([^"]*)"/g, (_all, name: string, list: string) => {
      const addresses = list.split(',').map((part) => moved(part.trim(), root));
      return `${name}"${addresses.join(', ')}"`;
    })
    .replace(
      /url\((["']?)(\/[^)"']*)\1\)/g,
      (_all, quote: string, address: string) => `url(${quote}${moved(address, root)}${quote})`,
    );
}

/**
 * A built site that works in any folder: its addresses from the root (`/za-nas/`,
 * `/fonts/…`) become addresses from each page (`../fonts/…`). A project site of GitHub Pages is
 * in a folder (`ana.github.io/pekarna/`), where addresses from the root lead elsewhere.
 * 404.html is shown at any address, so its own start from `base` (the folder, "/pekarna/").
 */
export function relativeSite(files: SiteFiles, base = '/'): Map<string, string | Uint8Array> {
  const result = new Map<string, string | Uint8Array>();
  for (const [path, contents] of files) {
    if (typeof contents !== 'string') {
      result.set(path, contents);
    } else if (path === '404.html') {
      result.set(path, relativeHtml(contents, base));
    } else if (path.endsWith('.html')) {
      result.set(path, relativeHtml(contents, rootOf(path)));
    } else if (path.endsWith('.webmanifest')) {
      result.set(
        path,
        contents.replace(
          /("(?:start_url|src)":\s*)"([^"]*)"/g,
          (_all, name: string, address: string) => `${name}"${moved(address, './')}"`,
        ),
      );
    } else {
      result.set(path, contents);
    }
  }
  return result;
}

/** The folder a repository's Pages are served from: "/" for `ana.github.io`, else its name. */
export function pagesBase(repository: string): string {
  const [owner = '', name = ''] = repository.split('/');
  return name.toLowerCase() === `${owner.toLowerCase()}.github.io` ? '/' : `/${name}/`;
}
