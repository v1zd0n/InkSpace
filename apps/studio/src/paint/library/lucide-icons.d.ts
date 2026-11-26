/**
 * One icon of Lucide (ISC) as its module keeps it: its name and the SVG elements it is made of.
 *
 * Every `lucide-react/dist/esm/icons/<name>.mjs` resolves to the same declaration file, which
 * names only the component, though each module also exports `__iconData`. Adding it to one
 * icon's module adds it to all of them.
 */
declare module 'lucide-react/dist/esm/icons/rocket.mjs' {
  export const __iconData: {
    name: string;
    size: number;
    node: [string, Record<string, string | number>][];
  };
}

export {};
