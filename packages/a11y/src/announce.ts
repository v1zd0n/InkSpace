export type Politeness = 'polite' | 'assertive';

/** How long a live region stays empty before the message goes in, in milliseconds. */
export const announceDelay = 50;

const politenessLevels: readonly Politeness[] = ['polite', 'assertive'];
const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** The live region of a politeness level, added once at the end of <body>, visually hidden. */
function liveRegion(doc: Document, politeness: Politeness): HTMLElement {
  const id = `ssb-live-${politeness}`;
  const existing = doc.getElementById(id);
  if (existing) return existing;

  const region = doc.createElement('div');
  region.id = id;
  region.setAttribute('aria-live', politeness);
  region.setAttribute('aria-atomic', 'true');
  Object.assign(region.style, {
    position: 'absolute',
    width: '1px',
    height: '1px',
    margin: '-1px',
    padding: '0',
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
    border: '0',
  });
  doc.body.append(region);
  return region;
}

/**
 * Adds the live regions ahead of time. Screen readers only watch regions that already exist,
 * so calling this when the app starts makes sure the first message is heard.
 */
export function prepareAnnouncer(doc: Document = globalThis.document): void {
  for (const politeness of politenessLevels) liveRegion(doc, politeness);
}

export interface AnnounceOptions {
  /** "polite" waits until the screen reader is quiet; "assertive" interrupts. Default polite. */
  politeness?: Politeness;
  document?: Document;
}

/**
 * Says a short message through screen readers without moving focus, e.g. "Selected: Heading"
 * or "Saved". The region is emptied first and filled a moment later, so the same message twice
 * in a row is announced twice; when messages come quickly, only the latest is said.
 */
export function announce(
  message: string,
  { politeness = 'polite', document: doc = globalThis.document }: AnnounceOptions = {},
): void {
  const region = liveRegion(doc, politeness);
  const pending = timers.get(region);
  if (pending !== undefined) clearTimeout(pending);

  region.textContent = '';
  timers.set(
    region,
    setTimeout(() => {
      region.textContent = message;
      timers.delete(region);
    }, announceDelay),
  );
}
