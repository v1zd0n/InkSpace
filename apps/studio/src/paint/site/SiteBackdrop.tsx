import { registry, renderDocument, siteFontIds } from '@ssb/blocks';
import type { Page } from '@ssb/schema';
import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { SiteData } from '../../api/pages';
import { BuildShowCursor, useShowFrame } from '../../editor/assistant/BuildShow';
import type { BlockBox } from '../../editor/preview/bridge';
import { previewFontCss } from '../../editor/preview/previewFonts';
import { type SectionBand, siteCanvasWidth, withoutDrawings } from './siteDrawing';

/**
 * Sections whose height follows the window are measured as on a desktop 900 px high, so the
 * bands match the site on a usual screen (the frame itself is as tall as the whole page).
 */
const windowHeightCss = `<style>
.t-section--tall { min-height: clamp(26rem, 576px, 44rem); }
.t-section--screen { min-height: clamp(30rem, 900px, 64rem); }
</style>`;

export interface SiteLayout {
  height: number;
  bands: SectionBand[];
}

/** Where the sections of the page are in a document of it, in pixels from its top. */
export function measureSections(doc: Document, ids: readonly string[]): SiteLayout {
  const scrollY = doc.defaultView?.scrollY ?? 0;
  const bands = ids.flatMap((id) => {
    const element = doc.querySelector(`[data-block-id="${id.replace(/"/g, '')}"]`);
    if (!element) return [];
    const rect = element.getBoundingClientRect();
    return [
      { id, top: rect.top + scrollY, height: rect.height, left: rect.left, width: rect.width },
    ];
  });
  const height = Math.ceil(
    Math.max(
      doc.documentElement.scrollHeight,
      doc.body?.scrollHeight ?? 0,
      ...bands.map((band) => band.top + band.height),
    ),
  );
  return { height, bands };
}

/** Where every block of a document is, in its pixels from the top (for the snail's cursor). */
export function measureBlocks(doc: Document): BlockBox[] {
  const scrollY = doc.defaultView?.scrollY ?? 0;
  return [...doc.querySelectorAll<HTMLElement>('[data-block-id]')].map((element) => {
    const rect = element.getBoundingClientRect();
    return {
      id: element.dataset.blockId ?? '',
      x: rect.left,
      y: rect.top + scrollY,
      width: rect.width,
      height: rect.height,
    };
  });
}

let measure: (doc: Document, ids: readonly string[]) => SiteLayout = measureSections;

/** Puts a page into a document that is already there, in place of what it showed. */
export function putPage(doc: Document, html: string): void {
  const next = new DOMParser().parseFromString(html, 'text/html');
  for (const { name, value } of [...next.documentElement.attributes]) {
    doc.documentElement.setAttribute(name, value);
  }
  doc.head.replaceChildren(...[...next.head.childNodes].map((node) => doc.importNode(node, true)));
  doc.body.replaceChildren(...[...next.body.childNodes].map((node) => doc.importNode(node, true)));
  for (const { name, value } of [...next.body.attributes]) doc.body.setAttribute(name, value);
}

/** The nearest box around `element` that scrolls up and down. */
function scrollerOf(element: HTMLElement | null): HTMLElement | null {
  for (let at = element?.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === 'auto' || overflowY === 'scroll') return at;
  }
  return null;
}

/** Tests have no layout engine: they give the sizes the page would have. */
export function setSiteMeasureForTests(next: typeof measureSections): () => void {
  const before = measure;
  measure = next;
  return () => {
    measure = before;
  };
}

/**
 * The page under a painting or a sketch: exactly what the site shows at 1280 px, in a frame that
 * runs no scripts and is as tall as the page – without the drawings over the sections when they
 * are in the painting itself. It says where the blocks asked for are whenever its size changes
 * (fonts and pictures arriving).
 */
export function SiteBackdrop({
  page,
  site,
  scale,
  blockIds,
  drawings = false,
  revealId = null,
  onLayout,
}: {
  page: Page;
  site: SiteData;
  scale: number;
  /** The blocks to measure. */
  blockIds: readonly string[];
  /** Show the drawings over the sections (not while they are being painted). */
  drawings?: boolean;
  /** A block to bring into view when the page is there, and again whenever it changes (the one
   * selected in the editor: blocks just made from a sketch, for one). */
  revealId?: string | null;
  onLayout(layout: SiteLayout): void;
}) {
  const { t } = useTranslation();
  // While the snail builds, the page of its show is drawn here, with its cursor over it; the
  // painting keeps the layout it had until the show ends.
  const showFrame = useShowFrame(page);
  const shownPage = showFrame?.page ?? page;
  const showing = showFrame !== null;
  const showingRef = useRef(showing);
  const [blockBoxes, setBlockBoxes] = useState<readonly BlockBox[]>([]);
  const reveal = showFrame?.changed[0] ?? revealId;
  const frameRef = useRef<HTMLIFrameElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Once per block: in between, the view stays where people scrolled it.
  const revealed = useRef<string | null>(null);
  const revealRef = useRef(reveal);
  const scaleRef = useRef(scale);
  useEffect(() => {
    revealRef.current = reveal;
    scaleRef.current = scale;
    showingRef.current = showing;
  }, [reveal, scale, showing]);
  const [fontCss, setFontCss] = useState<string | null>(null);
  const [height, setHeight] = useState(900);
  const fontIds = siteFontIds(site.tokens, [page], registry).join(' ');

  useEffect(() => {
    let cancelled = false;
    void previewFontCss(fontIds.split(' ')).then((css) => {
      if (!cancelled) setFontCss(css);
    });
    return () => {
      cancelled = true;
    };
  }, [fontIds]);

  const html = useMemo(
    () =>
      fontCss === null
        ? null
        : renderDocument(drawings ? shownPage : withoutDrawings(shownPage), {
            registry,
            tokens: site.tokens,
            settings: site.settings,
            mode: 'editor',
            head: `<style>${fontCss}</style>${windowHeightCss}`,
          }),
    [shownPage, site, fontCss, drawings],
  );

  // The frame gets its first document once; later pages are put into that same document, so it
  // never reloads (no flash, and what is observed stays the same element).
  const [firstHtml, setFirstHtml] = useState<string | null>(null);
  if (firstHtml === null && html !== null) setFirstHtml(html);

  const layoutRef = useRef(onLayout);
  const htmlRef = useRef(html);
  useEffect(() => {
    layoutRef.current = onLayout;
    htmlRef.current = html;
  }, [onLayout, html]);
  const idsKey = blockIds.join(',');
  const idsRef = useRef(idsKey);
  // What the frame's document shows now, and how to measure it again.
  const shown = useRef<string | null>(null);
  const reportRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || firstHtml === null) return;
    let observer: ResizeObserver | null = null;
    let frameId = 0;
    const report = () => {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      const ids = idsRef.current;
      const layout = measure(doc, ids ? ids.split(',') : []);
      setHeight(layout.height);
      if (showingRef.current) setBlockBoxes(measureBlocks(doc));
      else layoutRef.current(layout);
      const target = revealRef.current;
      if (target && revealed.current !== target) {
        revealed.current = target;
        const element = doc.querySelector(`[data-block-id="${target.replace(/"/g, '')}"]`);
        const box = boxRef.current;
        const scroller = scrollerOf(box);
        if (element && box && scroller) {
          const top = element.getBoundingClientRect().top + (doc.defaultView?.scrollY ?? 0);
          const onScreen = box.getBoundingClientRect().top + top * scaleRef.current;
          // The snail's work stays a third of the way down, clear of its bar above.
          const margin = showingRef.current ? scroller.clientHeight / 3 : 24;
          scroller.scrollTop += onScreen - scroller.getBoundingClientRect().top - margin;
        }
      }
    };
    reportRef.current = report;
    const onLoad = () => {
      const doc = frame.contentDocument;
      shown.current = firstHtml;
      // The page may have changed while the first document was loading.
      if (doc && htmlRef.current && htmlRef.current !== firstHtml) {
        putPage(doc, htmlRef.current);
        shown.current = htmlRef.current;
      }
      report();
      const body = doc?.body;
      if (body && typeof ResizeObserver !== 'undefined') {
        observer?.disconnect();
        // A frame later: the new height of the frame would resize what is being observed.
        observer = new ResizeObserver(() => {
          cancelAnimationFrame(frameId);
          frameId = requestAnimationFrame(report);
        });
        observer.observe(body);
      }
    };
    frame.addEventListener('load', onLoad);
    if (
      frame.contentDocument?.readyState === 'complete' &&
      frame.contentDocument.body?.childElementCount
    )
      onLoad();
    return () => {
      frame.removeEventListener('load', onLoad);
      observer?.disconnect();
      cancelAnimationFrame(frameId);
      reportRef.current = () => undefined;
    };
  }, [firstHtml]);

  // A changed page goes into the document that is there, and is measured again.
  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (html === null || shown.current === null || shown.current === html || !doc?.body) return;
    putPage(doc, html);
    shown.current = html;
    reportRef.current();
  }, [html]);

  // When the snail's show ends the painting follows the page again: it is measured anew (the
  // last frame is the page itself, so nothing else would measure it).
  useEffect(() => {
    if (!showing) reportRef.current();
  }, [showing]);

  // Other blocks to measure: the same page, measured again.
  useEffect(() => {
    if (idsRef.current === idsKey) return;
    idsRef.current = idsKey;
    reportRef.current();
  }, [idsKey]);

  if (firstHtml === null) return null;
  // The frame keeps its own size and is drawn smaller; the box around it takes the drawn size.
  return (
    <div
      ref={boxRef}
      className="site-backdrop"
      // Only to be seen: its links and buttons are not reached by Tab or by a screen reader.
      inert
      style={{ width: `${siteCanvasWidth * scale}px`, height: `${height * scale}px` }}
    >
      <iframe
        ref={frameRef}
        className="site-backdrop__frame"
        title={t('paint.site.backdrop')}
        // Read only: its layout is measured, and nothing in it runs.
        sandbox="allow-same-origin"
        srcDoc={firstHtml ?? undefined}
        tabIndex={-1}
        aria-hidden="true"
        style={{
          width: `${siteCanvasWidth}px`,
          height: `${height}px`,
          transform: `scale(${scale})`,
        }}
      />
      {showing && (
        <div
          className="build-show-layer"
          style={
            {
              width: `${siteCanvasWidth}px`,
              height: `${height}px`,
              transform: `scale(${scale})`,
              transformOrigin: '0 0',
              '--preview-scale': scale,
            } as CSSProperties
          }
        >
          <BuildShowCursor boxes={blockBoxes} />
        </div>
      )}
    </div>
  );
}
