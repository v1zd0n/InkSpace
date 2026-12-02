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

/** How a visitor sees the page (The visitor's eyes): as it is, or as one kind of visitor. */
export const visitorModes = [
  'none',
  'protanopia',
  'deuteranopia',
  'tritanopia',
  'blur',
  'tremor',
  'keyboard',
  'reader',
] as const;
export type VisitorMode = (typeof visitorModes)[number];

/** Something a visitor reaches with Tab or presses, measured in the preview. */
export interface VisitorTarget {
  /** The block it is in. */
  blockId: string | null;
  /** Its accessible name ('' when it has none). */
  name: string;
  /** Its place in the Tab order, from 1. */
  order: number;
  width: number;
  height: number;
}

/** From the preview to the studio. */
export type PreviewMessage =
  | { source: typeof previewSource; type: 'ready' }
  | { source: typeof previewSource; type: 'hover'; blockId: string | null }
  | { source: typeof previewSource; type: 'select'; blockId: string }
  | { source: typeof previewSource; type: 'edit-start'; blockId: string }
  | { source: typeof previewSource; type: 'edit-commit'; blockId: string; text: string }
  | { source: typeof previewSource; type: 'layout'; blocks: BlockBox[] }
  | { source: typeof previewSource; type: 'targets'; items: VisitorTarget[] };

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
  | {
      source: typeof studioSource;
      type: 'render';
      html: string;
      css: string;
      /** The part that has just come in while the snail builds: it spreads like ink. */
      ink?: string | null;
      /** The layer of a scene that has just been painted in: it slides into its place. */
      layer?: { id: string; layer: string } | null;
    }
  /** Show a place of the page: the snail is about to draw there. */
  | { source: typeof studioSource; type: 'look'; id: string; smooth: boolean }
  /** A walk down the page and back, so many milliseconds long; 0 ends it. */
  | { source: typeof studioSource; type: 'tour'; ms: number }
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
      /** Follow the changes softly instead of jumping to them. */
      smooth?: boolean;
    }
  /** Show the page as one kind of visitor sees it. */
  | { source: typeof studioSource; type: 'simulate'; mode: VisitorMode };

function isTarget(value: unknown): value is VisitorTarget {
  if (typeof value !== 'object' || value === null) return false;
  const target = value as Record<string, unknown>;
  return (
    (target.blockId === null || typeof target.blockId === 'string') &&
    typeof target.name === 'string' &&
    target.name.length <= 500 &&
    [target.order, target.width, target.height].every(
      (number) => typeof number === 'number' && Number.isFinite(number),
    )
  );
}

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
  if (message.type === 'edit-start' && typeof message.blockId === 'string')
    return { source: previewSource, type: 'edit-start', blockId: message.blockId };
  if (
    message.type === 'edit-commit' &&
    typeof message.blockId === 'string' &&
    typeof message.text === 'string' &&
    message.text.length <= 20_000
  )
    return {
      source: previewSource,
      type: 'edit-commit',
      blockId: message.blockId,
      text: message.text,
    };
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
  if (
    message.type === 'targets' &&
    Array.isArray(message.items) &&
    message.items.length <= maxBoxes &&
    message.items.every(isTarget)
  ) {
    const items = message.items.map(({ blockId, name, order, width, height }) => ({
      blockId,
      name,
      order,
      width,
      height,
    }));
    return { source: previewSource, type: 'targets', items };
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
 * - "simulate" shows the page as a kind of visitor sees it: through colour blindness or blurred
 *   sight (filters on the whole page), the targets too small for a shaking hand, or the Tab
 *   order (numbered dots joined by a line); the targets are reported to the studio.
 */
export function previewBridge(
  win: Window,
  parentWin: Pick<Window, 'postMessage'> = win.parent,
): void {
  const doc = win.document;
  let editing: { element: HTMLElement; html: string } | null = null;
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
  let simulation = 'none';
  // Colour blindness, as colour matrices (Viénot, Brettel and Mollon).
  const matrices: Record<string, string> = {
    protanopia: '0.567 0.433 0 0 0 0.558 0.442 0 0 0 0 0.242 0.758 0 0 0 0 0 1 0',
    deuteranopia: '0.625 0.375 0 0 0 0.7 0.3 0 0 0 0 0.3 0.7 0 0 0 0 0 1 0',
    tritanopia: '0.95 0.05 0 0 0 0 0.433 0.567 0 0 0 0.475 0.525 0 0 0 0 0 1 0',
  };
  // Red with white text (5.9:1), with words, never colour alone.
  const warn = '#b91c1c';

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

  /** What the visitor reaches with Tab, in order. */
  const reachable = () =>
    [
      ...doc.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([type="hidden"]), select, textarea, summary',
      ),
    ].filter((element) => !element.closest('[id^="ssb-"], .ssb-sim'));

  const nameOf = (element: HTMLElement) =>
    (
      element.getAttribute('aria-label') ??
      element.querySelector('img')?.getAttribute('alt') ??
      element.textContent ??
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();

  const simMark = (rect: DOMRect, text: string, colour: string, line: string) => {
    const box = doc.createElement('div');
    box.className = 'ssb-sim';
    box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, {
      position: 'absolute',
      zIndex: '2147483645',
      pointerEvents: 'none',
      boxSizing: 'border-box',
      border: `2px ${line} ${colour}`,
      top: `${rect.top + win.scrollY}px`,
      left: `${rect.left + win.scrollX}px`,
      width: `${Math.max(rect.width, 4)}px`,
      height: `${Math.max(rect.height, 4)}px`,
    });
    if (text) {
      const label = doc.createElement('span');
      label.textContent = text;
      Object.assign(label.style, {
        position: 'absolute',
        left: '-2px',
        bottom: '100%',
        padding: '1px 5px',
        font: '700 11px/1.4 system-ui, sans-serif',
        color: '#ffffff',
        background: colour,
        whiteSpace: 'nowrap',
      });
      box.append(label);
    }
    doc.body.append(box);
    return box;
  };

  const drawSimulation = () => {
    for (const old of doc.querySelectorAll('.ssb-sim')) old.remove();
    const root = doc.documentElement;
    if (simulation in matrices) {
      let defs = doc.getElementById('ssb-sim-filters');
      if (!defs) {
        defs = doc.createElementNS('http://www.w3.org/2000/svg', 'svg') as unknown as HTMLElement;
        defs.id = 'ssb-sim-filters';
        defs.setAttribute('aria-hidden', 'true');
        defs.setAttribute('style', 'position:absolute;width:0;height:0');
        defs.innerHTML = Object.entries(matrices)
          .map(
            ([name, values]) =>
              `<filter id="ssb-${name}"><feColorMatrix type="matrix" values="${values}"/></filter>`,
          )
          .join('');
        doc.body.append(defs);
      }
      root.style.filter = `url(#ssb-${simulation})`;
    } else if (simulation === 'blur') {
      root.style.filter = 'blur(2px) contrast(0.8)';
    } else {
      root.style.filter = '';
    }
    if (simulation !== 'keyboard' && simulation !== 'tremor') return;

    const items = reachable().map((element, index) => {
      const rect = element.getBoundingClientRect();
      return {
        element,
        rect,
        blockId: element.closest<HTMLElement>('[data-block-id]')?.dataset.blockId ?? null,
        name: nameOf(element).slice(0, 200),
        order: index + 1,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    });
    post({
      type: 'targets',
      items: items.map(({ blockId, name, order, width, height }) => ({
        blockId,
        name,
        order,
        width,
        height,
      })),
    });

    if (simulation === 'tremor') {
      for (const item of items) {
        if (item.width < 24 || item.height < 24) {
          simMark(item.rect, `${item.width} × ${item.height} px`, warn, 'dashed');
        }
      }
      return;
    }
    // The Tab order: a line from each stop to the next, and the stops numbered.
    const line = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    line.setAttribute('class', 'ssb-sim');
    line.setAttribute('aria-hidden', 'true');
    line.setAttribute(
      'style',
      `position:absolute;left:0;top:0;width:${doc.documentElement.scrollWidth}px;height:${doc.documentElement.scrollHeight}px;pointer-events:none;z-index:2147483644;overflow:visible`,
    );
    line.innerHTML = `<polyline fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="6 4" points="${items
      .map(
        (item) =>
          `${item.rect.left + win.scrollX + item.rect.width / 2},${item.rect.top + win.scrollY + item.rect.height / 2}`,
      )
      .join(' ')}"/>`;
    doc.body.append(line);
    for (const item of items) {
      const box = simMark(item.rect, '', item.name ? accent : warn, item.name ? 'solid' : 'dashed');
      const dot = doc.createElement('span');
      dot.textContent = item.name ? String(item.order) : `${item.order} ⚠`;
      Object.assign(dot.style, {
        position: 'absolute',
        left: '-12px',
        top: '-12px',
        minWidth: '22px',
        height: '22px',
        padding: '0 4px',
        boxSizing: 'border-box',
        font: '700 12px/22px system-ui, sans-serif',
        textAlign: 'center',
        color: '#ffffff',
        background: item.name ? accent : warn,
        borderRadius: '999px',
      });
      box.append(dot);
    }
  };

  const draw = () => {
    drawSimulation();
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

  // While the snail builds, a new part spreads over the page like a drop of ink on paper.
  const blot =
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 200'%3E%3Cpath d='M100 6C122 2 128 24 146 26C166 20 182 34 178 54C192 66 200 84 186 98C198 116 190 138 172 142C174 164 156 180 138 172C128 190 108 198 94 184C76 196 54 188 52 168C32 170 16 154 24 136C6 128 2 106 18 94C6 78 14 56 32 54C30 32 50 18 66 28C74 12 88 2 100 6Z'/%3E%3Ccircle cx='184' cy='24' r='9'/%3E%3Ccircle cx='14' cy='178' r='7'/%3E%3C/svg%3E\")";
  const spread = (id: string) => {
    const element = find(id);
    if (!element || typeof element.animate !== 'function') return;
    const style = element.style;
    style.setProperty('mask-image', blot);
    style.setProperty('mask-repeat', 'no-repeat');
    style.setProperty('mask-position', '18% 30%');
    const done = () => {
      for (const name of ['mask-image', 'mask-repeat', 'mask-position']) style.removeProperty(name);
    };
    const box = element.getBoundingClientRect();
    const wide = Math.max(box.width, box.height * 1.4) * 2.6;
    const ink = element.animate([{ maskSize: '40px 40px' }, { maskSize: `${wide}px ${wide}px` }], {
      duration: 1100,
      easing: 'cubic-bezier(.3,.1,.3,1)',
      fill: 'backwards',
    });
    style.setProperty('mask-size', `${wide}px ${wide}px`);
    ink.onfinish = () => {
      done();
      style.removeProperty('mask-size');
    };
    ink.oncancel = ink.onfinish;
  };

  // A layer of a scene comes up into its place (the sky comes down from above).
  const slideIn = (id: string, layer: string) => {
    const places: Record<string, string> = {
      backdrop: '.t-scene__backdrop',
      midground: '.t-scene__layer--mid',
      foreground: '.t-scene__layer--front',
      character: '.t-scene__character',
    };
    const selector = places[layer];
    const element = selector ? find(id)?.querySelector(selector) : null;
    if (!element || typeof element.animate !== 'function') return;
    element.animate(
      [
        { opacity: 0, transform: layer === 'backdrop' ? 'scale(1.08)' : 'translateY(38%)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 640, easing: 'cubic-bezier(.2,.9,.3,1.15)' },
    );
  };

  // A walk down the finished page and back to its top; people end it by doing anything.
  let walking = 0;
  const walk = (ms: number) => {
    win.cancelAnimationFrame(walking);
    walking = 0;
    const page = doc.scrollingElement ?? doc.documentElement;
    if (ms <= 0) return;
    page.scrollTop = 0;
    const down = page.scrollHeight - win.innerHeight;
    if (down <= 0) return;
    let start = 0;
    const stop = () => {
      win.cancelAnimationFrame(walking);
      walking = 0;
      for (const name of ['wheel', 'pointerdown', 'keydown', 'touchstart'])
        win.removeEventListener(name, stop);
    };
    for (const name of ['wheel', 'pointerdown', 'keydown', 'touchstart'])
      win.addEventListener(name, stop, { passive: true });
    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / ms);
      // Down for most of the way, then quickly home.
      const along = t < 0.78 ? t / 0.78 : 1 - (t - 0.78) / 0.22;
      const eased = along * along * (3 - 2 * along);
      page.scrollTop = down * eased;
      if (t < 1) walking = win.requestAnimationFrame(step);
      else stop();
    };
    walking = win.requestAnimationFrame(step);
  };

  win.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== parentWin) return;
    const message = event.data as StudioMessage | undefined;
    if (!message || message.source !== 'ssb-studio') return;
    if (message.type === 'render') {
      editing = null;
      const style = doc.head.querySelector('style');
      if (style) style.textContent = message.css;
      doc.body.innerHTML = message.html;
      quiet();
      if (typeof message.ink === 'string') spread(message.ink);
      if (message.layer) slideIn(message.layer.id, message.layer.layer);
      redraw();
    } else if (message.type === 'look') {
      find(message.id)?.scrollIntoView({
        block: 'center',
        behavior: message.smooth ? 'smooth' : 'auto',
      });
    } else if (message.type === 'tour') {
      walk(message.ms);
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
    } else if (message.type === 'simulate') {
      simulation = typeof message.mode === 'string' ? message.mode : 'none';
      draw();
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
        find(proposed[0].id)?.scrollIntoView({
          block: 'center',
          behavior: message.smooth ? 'smooth' : 'auto',
        });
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
    if (editing?.element.contains(event.target as Node)) return;
    event.preventDefault();
    const id = blockOf(event.target)?.dataset.blockId;
    if (id) post({ type: 'select', blockId: id });
  });
  doc.addEventListener('dblclick', (event) => {
    const element = blockOf(event.target);
    if (!element || !['heading', 'text'].includes(element.dataset.blockType ?? '') || editing)
      return;
    event.preventDefault();
    editing = { element, html: element.innerHTML };
    element.contentEditable = 'plaintext-only';
    element.tabIndex = 0;
    post({ type: 'edit-start', blockId: element.dataset.blockId! });
    element.focus();
    win.getSelection()?.selectAllChildren(element);
  });
  doc.addEventListener('keydown', (event) => {
    if (!editing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      const { element, html } = editing;
      editing = null;
      element.innerHTML = html;
      element.removeAttribute('contenteditable');
      element.removeAttribute('tabindex');
    } else if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      editing.element.blur();
    }
  });
  doc.addEventListener('focusout', (event) => {
    if (!editing || event.target !== editing.element) return;
    const { element, html } = editing;
    const text = element.innerText;
    editing = null;
    element.innerHTML = html;
    element.removeAttribute('contenteditable');
    element.removeAttribute('tabindex');
    post({ type: 'edit-commit', blockId: element.dataset.blockId!, text });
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
