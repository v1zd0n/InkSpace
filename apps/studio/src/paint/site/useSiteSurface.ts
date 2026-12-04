import { announce } from '@ssb/a11y';
import { findBlock, type Page } from '@ssb/schema';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { uploadMedia } from '../../api/blog';
import { useEditorStore } from '../../editor/editorStore';
import type { PaintEngine } from '../PaintEngine';
import type { SiteLayout } from './SiteBackdrop';
import {
  bandAt,
  cleanBands,
  drawingOperations,
  type Gap,
  gapsBetween,
  isBlank,
  pixelSignature,
  type SectionBand,
  type SectionChange,
  siteCanvasWidth,
} from './siteDrawing';

/** A picture from an address (a drawing of a section), or null when it cannot be loaded. */
async function loadPicture(url: string): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap === 'undefined') return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return await createImageBitmap(await response.blob());
  } catch {
    return null;
  }
}

/** Pixels as a PNG file with a transparent background. */
function pngOf(image: ImageData): Promise<Blob | null> {
  const out = document.createElement('canvas');
  out.width = image.width;
  out.height = image.height;
  const ctx = out.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.putImageData(image, 0, 0);
  return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
}

/** The drawing a section of the page carries, if any. */
function drawingOf(page: Page, id: string): string | null {
  const drawing = findBlock(page, id)?.block.props.drawing;
  return typeof drawing === 'string' && drawing.trim() ? drawing.trim() : null;
}

/** Whether something is painted in the parts of the painting outside every section. */
function paintedOutside(engine: PaintEngine, gaps: readonly Gap[]): boolean {
  return gaps.some((gap) => !isBlank(engine.bandPixels(gap.top, gap.height).data));
}

export type SiteSaveState = 'idle' | 'saving' | 'failed';

interface Layout {
  height: number;
  bands: SectionBand[];
  gaps: Gap[];
}

/**
 * Painting over the site: the drawings of the page's sections are put together into one painting
 * over the page, and kept back into the sections – each section gets the band of the painting
 * that lies over it, as a picture of its own. Only the sections that changed are uploaded, and
 * all of them change in one step of the page's history.
 */
export function useSiteSurface({
  engine,
  active,
  projectId,
  changes,
}: {
  engine: PaintEngine | null;
  active: boolean;
  projectId: string;
  /** How many times the painting has changed, as last rendered. */
  changes: number;
}) {
  const { t } = useTranslation();
  const [kept, setKept] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<SiteSaveState>('idle');
  const [outside, setOutside] = useState(false);
  const keptRef = useRef<number | null>(null);
  const layoutRef = useRef<Layout | null>(null);
  // What each section's band looked like when it was last loaded or kept.
  const signatures = useRef(new Map<string, string>());
  const loadedFor = useRef<string | null>(null);
  const round = useRef(0);

  const keep = useCallback((at: number | null) => {
    keptRef.current = at;
    setKept(at);
  }, []);
  const isDirty = useCallback(
    () => keptRef.current !== null && engine !== null && engine.changes !== keptRef.current,
    [engine],
  );

  /** The sections' drawings put together over the page, as a new start of the painting. */
  const compose = useCallback(
    async (next: Layout) => {
      const page = useEditorStore.getState().page;
      if (!engine || !page) return;
      const mine = ++round.current;
      const pictures = await Promise.all(
        next.bands.map(async (band) => {
          const url = drawingOf(page, band.id);
          return { band, picture: url ? await loadPicture(url) : null };
        }),
      );
      // The page measured itself again meanwhile (or the site was left): that round wins.
      if (mine !== round.current) return;
      const sheet = document.createElement('canvas');
      sheet.width = siteCanvasWidth;
      sheet.height = next.height;
      const ctx = sheet.getContext('2d');
      for (const { band, picture } of pictures) {
        if (!picture || !ctx) continue;
        const height = (picture.height * siteCanvasWidth) / (picture.width || siteCanvasWidth);
        ctx.drawImage(picture, 0, band.top, siteCanvasWidth, height);
      }
      engine.setBackground('transparent');
      engine.load(sheet, [], siteCanvasWidth, next.height);
      engine.setOverSite(true, next.gaps);
      signatures.current = new Map(
        next.bands.map((band) => [
          band.id,
          pixelSignature(engine.bandPixels(band.top, band.height).data),
        ]),
      );
      keep(engine.changes);
    },
    [engine, keep],
  );

  /** The page measured itself: lay the painting over it (again, while nothing new is drawn). */
  const onLayout = useCallback(
    (measured: SiteLayout) => {
      if (!engine || !active) return;
      const height = Math.max(1, Math.ceil(measured.height));
      const bands = cleanBands(measured.bands, height);
      const key = `${height}|${bands.map((band) => `${band.id}:${band.top}:${band.height}`).join(',')}`;
      if (loadedFor.current === key) return;
      loadedFor.current = key;
      const next = { height, bands, gaps: gapsBetween(bands, height) };
      layoutRef.current = next;
      if (!isDirty()) {
        void compose(next);
        return;
      }
      // Something is drawn already: keep it, and follow the page's new size and sections.
      engine.resize(siteCanvasWidth, height);
      engine.setOverSite(true, next.gaps);
    },
    [engine, active, compose, isDirty],
  );

  /** Keeps the painting in the sections of the page, and says what happened. */
  const save = useCallback(async (): Promise<boolean> => {
    const current = layoutRef.current;
    const page = useEditorStore.getState().page;
    if (!engine || !current || !page || keptRef.current === null) return false;
    engine.commitFloating();
    engine.flattenDrawings();
    const keptAt = engine.changes;
    // Every band is read now: the painting may change, or go, while the bands upload.
    const bands = current.bands.map((band) => ({
      band,
      pixels: engine.bandPixels(band.top, band.height),
    }));
    const lost = paintedOutside(engine, current.gaps);
    setOutside(lost);
    setSaveState('saving');
    const found: SectionChange[] = [];
    const nextSignatures = new Map(signatures.current);
    try {
      for (const { band, pixels } of bands) {
        const signature = pixelSignature(pixels.data);
        if (signature === signatures.current.get(band.id)) continue;
        if (!isBlank(pixels.data)) {
          const blob = await pngOf(pixels);
          if (!blob) throw new Error('The drawing could not be made into a picture.');
          const media = await uploadMedia(projectId, blob, 'drawing.png');
          found.push({ id: band.id, kind: 'set', url: media.url });
        } else if (drawingOf(page, band.id)) {
          found.push({ id: band.id, kind: 'remove' });
        }
        nextSignatures.set(band.id, signature);
      }
    } catch {
      setSaveState('failed');
      announce(t('paint.site.saveFailed'));
      return false;
    }
    if (found.length) {
      useEditorStore.getState().apply(drawingOperations(found), t('paint.site.historyLabel'));
    }
    signatures.current = nextSignatures;
    if (keptRef.current !== null) keep(keptAt);
    setSaveState('idle');
    const said = found.length
      ? t('paint.site.saved', { count: found.length })
      : t('paint.site.nothingToSave');
    announce(lost ? `${said} ${t('paint.site.outside')}` : said);
    return true;
  }, [engine, projectId, keep, t]);

  /** The section under a height of the painting (for saying where the keyboard's cursor is). */
  const sectionAt = useCallback((y: number): SectionBand | null => {
    const layout = layoutRef.current;
    return layout ? bandAt(layout.bands, y) : null;
  }, []);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  // Leaving the paint mode: what was drawn on the site is kept. (Declared first, so it runs
  // before the site is let go below.)
  useEffect(
    () => () => {
      if (isDirty()) void saveRef.current();
    },
    [isDirty],
  );

  useEffect(() => {
    if (!active) return;
    return () => {
      round.current += 1;
      loadedFor.current = null;
      layoutRef.current = null;
      engine?.setOverSite(false);
      keep(null);
    };
  }, [active, engine, keep]);

  return {
    onLayout,
    save,
    isDirty,
    sectionAt,
    saveState,
    outside,
    /** The drawings of the sections are on the painting: it can be painted on. */
    ready: active && kept !== null,
    dirty: active && kept !== null && changes !== kept,
  };
}
