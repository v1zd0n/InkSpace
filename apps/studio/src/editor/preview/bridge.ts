/**
 * Messages between the studio and the live preview. The preview is a sandboxed iframe with its
 * own document, so the site's CSS never mixes with the studio's; the two sides only talk
 * through postMessage.
 */
export const previewSource = 'ssb-preview';
export const studioSource = 'ssb-studio';

/** Where a block is in the preview, in CSS pixels from the top left of the frame's viewport. */
export interface BlockBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** From the preview to the studio. */
export type PreviewMessage =
  | { source: typeof previewSource; type: 'ready' }
  | { source: typeof previewSource; type: 'hover'; blockId: string | null }
  | { source: typeof previewSource; type: 'select'; blockId: string }
  | { source: typeof previewSource; type: 'layout'; blocks: BlockBox[] };

/** More boxes than any real page has; a bigger message is ignored. */
const maxBoxes = 5000;

function isBox(value: unknown): value is BlockBox {
  if (typeof value !== 'object' || value === null) return false;
  const box = value as Record<string, unknown>;
  return (
    typeof box.id === 'string' &&
    [box.x, box.y, box.width, box.height].every(
      (number) => typeof number === 'number' && Number.isFinite(number),
    )
  );
}

/** A block to outline in the preview, with the name shown on the outline. */
export interface OverlayTarget {
  id: string;
  label: string;
}

/** From the studio to the preview. */
export type StudioMessage =
  | { source: typeof studioSource; type: 'render'; html: string; css: string }
  /** @font-face rules of the theme's web fonts (data: URLs), kept apart from the page CSS. */
  | { source: typeof studioSource; type: 'fonts'; css: string }
  | {
      source: typeof studioSource;
      type: 'highlight';
      selected: OverlayTarget | null;
      hovered: OverlayTarget | null;
      /** Blocks the recognizer was unsure about, outlined until people check them (A15). */
      uncertain?: OverlayTarget[];
      /** Blocks an assistant's proposal adds or changes, outlined until it is accepted (A18). */
      proposed?: OverlayTarget[];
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
  if (
    message.type === 'layout' &&
    Array.isArray(message.blocks) &&
    message.blocks.length <= maxBoxes &&
    message.blocks.every(isBox)
  ) {
    const blocks = message.blocks.map(({ id, x, y, width, height }) => ({
      id,
      x,
      y,
      width,
      height,
    }));
    return { source: previewSource, type: 'layout', blocks };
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
 * - "fonts" puts the theme's web fonts into their own <style>, which "render" never replaces.
 * - "layout" tells the studio where every block is (after each render, scroll and resize), so
 *   blocks can be dragged and dropped over the preview.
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
  let uncertain: OverlayTarget[] = [];
  let proposed: OverlayTarget[] = [];
  let lastProposed = '';
  // Amber with white text (4.8:1), dashed, with a label in words: never colour alone.
  const unsure = '#a8530a';
  // Green with white text (5.0:1), solid, also with a label in words.
  const proposal = '#15803d';
  let lastHover: string | null = null;
  let layoutPending = false;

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

  /** Outlines with a label for a group of blocks: unsure ones or ones a proposal changes. */
  const drawMarks = (
    kind: 'uncertain' | 'proposed',
    targets: OverlayTarget[],
    colour: string,
    line: string,
  ) => {
    for (const old of doc.querySelectorAll(`.ssb-overlay-${kind}`)) old.remove();
    for (const target of targets) {
      const element = find(target.id);
      if (!element || target.id === selected?.id) continue;
      const rect = element.getBoundingClientRect();
      const box = doc.createElement('div');
      box.className = `ssb-overlay-${kind}`;
      box.setAttribute('aria-hidden', 'true');
      Object.assign(box.style, {
        position: 'absolute',
        zIndex: '2147483646',
        pointerEvents: 'none',
        boxSizing: 'border-box',
        border: `2px ${line} ${colour}`,
        top: `${rect.top + win.scrollY}px`,
        left: `${rect.left + win.scrollX}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      });
      const label = doc.createElement('span');
      label.textContent = target.label;
      Object.assign(label.style, {
        position: 'absolute',
        right: '-2px',
        top: '-2px',
        padding: '2px 6px',
        font: '600 12px/1.4 system-ui, sans-serif',
        color: '#ffffff',
        background: colour,
        whiteSpace: 'nowrap',
      });
      box.append(label);
      doc.body.append(box);
    }
  };

  const draw = () => {
    place('hovered', hovered && hovered.id !== selected?.id ? hovered : null);
    place('selected', selected);
    drawMarks('uncertain', uncertain, unsure, 'dashed');
    drawMarks('proposed', proposed, proposal, 'solid');
  };

  // At most one layout message per frame, however many scroll events come.
  const sendLayout = () => {
    if (layoutPending) return;
    layoutPending = true;
    win.requestAnimationFrame(() => {
      layoutPending = false;
      const blocks = [...doc.querySelectorAll<HTMLElement>('[data-block-id]')].map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          id: element.dataset.blockId,
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        };
      });
      post({ type: 'layout', blocks });
    });
  };

  const redraw = () => {
    draw();
    sendLayout();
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
      redraw();
    } else if (message.type === 'fonts') {
      let fonts = doc.getElementById('ssb-fonts');
      if (!fonts) {
        fonts = doc.createElement('style');
        fonts.id = 'ssb-fonts';
        doc.head.append(fonts);
      }
      fonts.textContent = message.css;
      // Text gets wider or narrower when the fonts arrive.
      void doc.fonts?.ready.then(redraw);
    } else if (message.type === 'highlight') {
      selected = message.selected;
      hovered = message.hovered;
      uncertain = Array.isArray(message.uncertain) ? message.uncertain : [];
      proposed = Array.isArray(message.proposed) ? message.proposed : [];
      draw();
      if (message.reveal && selected) find(selected.id)?.scrollIntoView({ block: 'nearest' });
      // A new proposal: show its first change.
      const proposedKey = proposed.map((target) => target.id).join(' ');
      if (proposedKey && proposedKey !== lastProposed && proposed[0]) {
        find(proposed[0].id)?.scrollIntoView({ block: 'center' });
      }
      lastProposed = proposedKey;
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
  win.addEventListener('resize', redraw);
  win.addEventListener('scroll', redraw, { passive: true });
  // Images change the layout when they finish loading.
  doc.addEventListener('load', sendLayout, true);

  quiet();
  post({ type: 'ready' });
  sendLayout();
}

/** The bridge as an inline script for the preview document. */
export function bridgeScript(): string {
  return `<script>(${previewBridge.toString()})(window);</script>`;
}
