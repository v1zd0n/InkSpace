/**
 * Messages between the studio and the live preview. The preview is a sandboxed iframe with its
 * own document, so the site's CSS never mixes with the studio's; the two sides only talk
 * through postMessage.
 */
export const previewSource = 'ssb-preview';
export const studioSource = 'ssb-studio';

/** From the preview to the studio. */
export type PreviewMessage =
  | { source: typeof previewSource; type: 'ready' }
  | { source: typeof previewSource; type: 'hover'; blockId: string | null }
  | { source: typeof previewSource; type: 'select'; blockId: string };

/** A block to outline in the preview, with the name shown on the outline. */
export interface OverlayTarget {
  id: string;
  label: string;
}

/** From the studio to the preview. */
export type StudioMessage =
  | { source: typeof studioSource; type: 'render'; html: string; css: string }
  | {
      source: typeof studioSource;
      type: 'highlight';
      selected: OverlayTarget | null;
      hovered: OverlayTarget | null;
      /** Scroll the selected block into view (when it was selected outside the preview). */
      reveal: boolean;
    };

/** Checks a message the studio received; null when it is not a valid preview message. */
export function parsePreviewMessage(value: unknown): PreviewMessage | null {
  if (typeof value !== 'object' || value === null) return null;
  const message = value as Record<string, unknown>;
  if (message.source !== previewSource) return null;
  if (message.type === 'ready') return { source: previewSource, type: 'ready' };
  if (
    message.type === 'hover' &&
    (message.blockId === null || typeof message.blockId === 'string')
  ) {
    return { source: previewSource, type: 'hover', blockId: message.blockId };
  }
  if (message.type === 'select' && typeof message.blockId === 'string') {
    return { source: previewSource, type: 'select', blockId: message.blockId };
  }
  return null;
}

/**
 * Runs inside the preview iframe. It is turned into a <script> with toString(), so it must not
 * use anything from outside its own body (imports, constants, helpers).
 *
 * - Pointer over a block → "hover"; click on a block → "select". Links do not navigate.
 * - "render" replaces the page body and CSS without reloading, so the scroll position stays.
 * - "highlight" draws the selection and hover outlines with the block's name.
 * - Links and buttons get tabindex="-1": the preview is for looking; keyboard users edit
 *   through the layers tree and the settings panel.
 */
export function previewBridge(
  win: Window,
  parentWin: Pick<Window, 'postMessage'> = win.parent,
): void {
  const doc = win.document;
  const accent = '#1d4ed8';
  let selected: OverlayTarget | null = null;
  let hovered: OverlayTarget | null = null;
  let lastHover: string | null = null;

  const post = (message: Record<string, unknown>) =>
    parentWin.postMessage({ source: 'ssb-preview', ...message }, '*');

  const blockOf = (target: EventTarget | null): HTMLElement | null => {
    const element = target as Element | null;
    return element && typeof element.closest === 'function'
      ? element.closest<HTMLElement>('[data-block-id]')
      : null;
  };

  const find = (id: string): HTMLElement | null => {
    for (const element of doc.querySelectorAll<HTMLElement>('[data-block-id]')) {
      if (element.dataset.blockId === id) return element;
    }
    return null;
  };

  const quiet = () => {
    for (const element of doc.querySelectorAll('a, button, input, select, textarea, [tabindex]')) {
      element.setAttribute('tabindex', '-1');
    }
  };

  const overlay = (kind: 'selected' | 'hovered'): HTMLElement => {
    const id = `ssb-overlay-${kind}`;
    const existing = doc.getElementById(id);
    if (existing) return existing;
    const box = doc.createElement('div');
    box.id = id;
    box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, {
      position: 'absolute',
      zIndex: '2147483647',
      pointerEvents: 'none',
      boxSizing: 'border-box',
      border: `2px ${kind === 'selected' ? 'solid' : 'dashed'} ${accent}`,
      display: 'none',
    });
    const label = doc.createElement('span');
    Object.assign(label.style, {
      position: 'absolute',
      left: '-2px',
      padding: '2px 6px',
      font: '600 12px/1.4 system-ui, sans-serif',
      color: '#ffffff',
      background: accent,
      whiteSpace: 'nowrap',
    });
    box.append(label);
    doc.body.append(box);
    return box;
  };

  const place = (kind: 'selected' | 'hovered', target: OverlayTarget | null) => {
    const box = overlay(kind);
    const element = target ? find(target.id) : null;
    if (!target || !element) {
      box.style.display = 'none';
      return;
    }
    const rect = element.getBoundingClientRect();
    Object.assign(box.style, {
      display: 'block',
      top: `${rect.top + win.scrollY}px`,
      left: `${rect.left + win.scrollX}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    const label = box.firstElementChild as HTMLElement | null;
    if (label) {
      label.textContent = target.label;
      // Above the block, or inside it when the block touches the top of the page.
      Object.assign(
        label.style,
        rect.top + win.scrollY < 24 ? { top: '0', bottom: '' } : { top: '', bottom: '100%' },
      );
    }
  };

  const draw = () => {
    place('hovered', hovered && hovered.id !== selected?.id ? hovered : null);
    place('selected', selected);
  };

  win.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== parentWin) return;
    const message = event.data as StudioMessage | undefined;
    if (!message || message.source !== 'ssb-studio') return;
    if (message.type === 'render') {
      const style = doc.head.querySelector('style');
      if (style) style.textContent = message.css;
      doc.body.innerHTML = message.html;
      quiet();
      draw();
    } else if (message.type === 'highlight') {
      selected = message.selected;
      hovered = message.hovered;
      draw();
      if (message.reveal && selected) find(selected.id)?.scrollIntoView({ block: 'nearest' });
    }
  });

  doc.addEventListener('mouseover', (event) => {
    const id = blockOf(event.target)?.dataset.blockId ?? null;
    if (id === lastHover) return;
    lastHover = id;
    post({ type: 'hover', blockId: id });
  });
  doc.documentElement.addEventListener('mouseleave', () => {
    lastHover = null;
    post({ type: 'hover', blockId: null });
  });
  doc.addEventListener('click', (event) => {
    event.preventDefault();
    const id = blockOf(event.target)?.dataset.blockId;
    if (id) post({ type: 'select', blockId: id });
  });
  doc.addEventListener('submit', (event) => event.preventDefault());
  win.addEventListener('resize', draw);
  win.addEventListener('scroll', draw, { passive: true });

  quiet();
  post({ type: 'ready' });
}

/** The bridge as an inline script for the preview document. */
export function bridgeScript(): string {
  return `<script>(${previewBridge.toString()})(window);</script>`;
}
