import { registry, renderDocument } from '@ssb/blocks';
import type { Page } from '@ssb/schema';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { SiteData } from '../../api/pages';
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
    return [{ id, top: rect.top + scrollY, height: rect.height }];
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

let measure: (doc: Document, ids: readonly string[]) => SiteLayout = measureSections;

/** Tests have no layout engine: they give the sizes the page would have. */
export function setSiteMeasureForTests(next: typeof measureSections): () => void {
  const before = measure;
  measure = next;
  return () => {
    measure = before;
  };
}

/**
 * The page as the background of the painting: exactly what the site shows at 1280 px, without
 * the drawings (they are in the painting), in a frame that runs no scripts and is as tall as the
 * page. It says where its sections are whenever its size changes (fonts and pictures arriving).
 */
export function SiteBackdrop({
  page,
  site,
  scale,
  sectionIds,
  onLayout,
}: {
  page: Page;
  site: SiteData;
  scale: number;
  sectionIds: readonly string[];
  onLayout(layout: SiteLayout): void;
}) {
  const { t } = useTranslation();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [fontCss, setFontCss] = useState<string | null>(null);
  const [height, setHeight] = useState(900);
  const fonts = site.tokens.fonts;

  useEffect(() => {
    let cancelled = false;
    void previewFontCss([fonts.heading, fonts.body]).then((css) => {
      if (!cancelled) setFontCss(css);
    });
    return () => {
      cancelled = true;
    };
  }, [fonts.heading, fonts.body]);

  const html = useMemo(
    () =>
      fontCss === null
        ? null
        : renderDocument(withoutDrawings(page), {
            registry,
            tokens: site.tokens,
            settings: site.settings,
            mode: 'editor',
            head: `<style>${fontCss}</style>${windowHeightCss}`,
          }),
    [page, site, fontCss],
  );

  const layoutRef = useRef(onLayout);
  useEffect(() => {
    layoutRef.current = onLayout;
  }, [onLayout]);
  const idsKey = sectionIds.join(',');

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || html === null) return;
    let observer: ResizeObserver | null = null;
    let frameId = 0;
    const report = () => {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      const layout = measure(doc, idsKey ? idsKey.split(',') : []);
      setHeight(layout.height);
      layoutRef.current(layout);
    };
    const onLoad = () => {
      report();
      const body = frame.contentDocument?.body;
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
    // The document may already be there (a page that changed while the frame stayed).
    if (
      frame.contentDocument?.readyState === 'complete' &&
      frame.contentDocument.body?.childElementCount
    )
      onLoad();
    return () => {
      frame.removeEventListener('load', onLoad);
      observer?.disconnect();
      cancelAnimationFrame(frameId);
    };
  }, [html, idsKey]);

  if (html === null) return null;
  // The frame keeps its own size and is drawn smaller; the box around it takes the drawn size.
  return (
    <div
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
        srcDoc={html}
        tabIndex={-1}
        aria-hidden="true"
        style={{
          width: `${siteCanvasWidth}px`,
          height: `${height}px`,
          transform: `scale(${scale})`,
        }}
      />
    </div>
  );
}
