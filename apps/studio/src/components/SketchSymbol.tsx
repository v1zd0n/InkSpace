/** The symbols of the "how to draw" legend: what to draw for each kind of block. */
export const sketchSymbols = ['image', 'text', 'heading', 'button', 'video', 'menu'] as const;
export type SketchSymbolKind = (typeof sketchSymbols)[number];

/**
 * One symbol drawn like a quick pen sketch. Decoration only: the legend names each symbol in
 * words next to it.
 */
export function SketchSymbol({ kind }: { kind: SketchSymbolKind }) {
  return (
    <svg
      className={`sketch-symbol sketch-symbol--${kind}`}
      viewBox="0 0 96 64"
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'image' && (
        <>
          <path pathLength={1} d="M10 8 L86 9 L85 56 L11 55 Z" />
          <path pathLength={1} d="M13 11 L83 53 M83 12 L14 52" />
        </>
      )}
      {kind === 'text' && (
        <path
          pathLength={1}
          d="M10 18 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 M10 36 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 M10 54 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6"
        />
      )}
      {kind === 'heading' && (
        <path pathLength={1} className="sketch-symbol__thick" d="M12 32 C30 29 56 35 84 31" />
      )}
      {kind === 'button' && <path pathLength={1} d="M18 22 L78 21 L79 43 L17 44 Z" />}
      {kind === 'video' && (
        <>
          <path pathLength={1} d="M10 8 L86 9 L85 56 L11 55 Z" />
          <path pathLength={1} d="M40 21 L60 32 L40 43 Z" />
        </>
      )}
      {kind === 'menu' && <path pathLength={1} d="M30 18 L66 18 M30 32 L66 32 M30 46 L66 46" />}
    </svg>
  );
}
