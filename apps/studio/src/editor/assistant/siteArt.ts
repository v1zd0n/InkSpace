import { announce } from '@ssb/a11y';
import { findBlock, type Operation } from '@ssb/schema';
import { create } from 'zustand';

import { uploadMedia } from '../../api/blog';
import { apiUrl } from '../../api/client';
import { getPage, saveOperations } from '../../api/pages';
import { i18n } from '../../i18n';
import { useEditorStore } from '../editorStore';
import { type ArtSlot, type SiteArt, siteArtSchema } from './siteParts';

const updateProps = (id: string, prop: string, url: string): Operation => ({
  type: 'updateProps',
  id,
  patch: { [prop]: url },
});

/**
 * The pictures of a site the snail made, painted one after another after the site is accepted:
 * each waits in the free queue of AI Horde (minutes), is checked, and is drawn in front of
 * people – the snail sketches it and colours it in over its place in the preview – before it
 * goes into its block (one step to undo). A picture that fails leaves its place as it was, and
 * the snail says so; nothing bad is ever shown.
 */

export interface ArtWaiting {
  slot: ArtSlot;
  phase: 'queued' | 'painting' | 'checking' | 'cutout';
  position?: number;
  seconds?: number;
}

/** A picture being drawn over its place: the overlay plays it and then calls `finish`. */
export interface ArtShowing {
  slot: ArtSlot;
  art: SiteArt;
  name: string;
}

interface SiteArtState {
  /** Whose pictures these are: a site the snail made, or a ready-made site's painted again. */
  source: 'site' | 'template' | null;
  /** How many pictures the run paints. */
  total: number;
  /** Whether people stopped the run. */
  stopped: boolean;
  waiting: ArtWaiting | null;
  /** How many pictures are still to come after this one. */
  left: number;
  showing: ArtShowing | null;
  finished: () => void;
  painted: number;
  failed: number;
  controller: AbortController | null;
  stop(): void;
}

export const useSiteArt = create<SiteArtState>()((set, get) => ({
  source: null,
  total: 0,
  stopped: false,
  waiting: null,
  left: 0,
  showing: null,
  finished: () => undefined,
  painted: 0,
  failed: 0,
  controller: null,
  stop: () => {
    get().controller?.abort();
    get().finished();
    set({ waiting: null, left: 0, showing: null, controller: null, stopped: true });
  },
}));

type StreamPart = { type: string; data?: unknown; errorText?: string };

/** The parts of a UI message stream (server-sent events), one by one. */
export async function* readParts(response: Response): AsyncGenerator<StreamPart> {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    let end = buffer.indexOf('\n\n');
    while (end >= 0) {
      const event = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      for (const line of event.split('\n')) {
        if (!line.startsWith('data: ')) continue;
        const payload = line.slice(6).trim();
        if (payload === '[DONE]') return;
        try {
          yield JSON.parse(payload) as StreamPart;
        } catch {
          // A broken event is skipped; the next ones still come.
        }
      }
      end = buffer.indexOf('\n\n');
    }
    if (done) return;
  }
}

/** Paints one picture of a site on the snail's own route; its progress goes to `onWait`. */
export async function paintOne(
  projectId: string,
  slot: ArtSlot,
  signal: AbortSignal,
  onWait: (waiting: ArtWaiting) => void,
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<SiteArt> {
  const response = await send(apiUrl(`/projects/${encodeURIComponent(projectId)}/assistant/art`), {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    signal,
    body: JSON.stringify({
      slot: slot.slot,
      kind: slot.kind,
      kit: slot.kit,
      subject: slot.subject,
      palette: slot.palette,
      ...(slot.space ? { space: slot.space } : {}),
      ...(slot.adapt ? { adapt: slot.adapt } : {}),
    }),
  });
  if (!response.ok) {
    const problem = (await response.json().catch(() => ({}))) as { code?: string };
    throw new Error(problem.code ?? 'drawing_unavailable');
  }
  for await (const part of readParts(response)) {
    if (part.type === 'data-generation-progress') {
      const data = part.data as Partial<ArtWaiting> | undefined;
      const phase = data?.phase;
      if (phase === 'queued' || phase === 'painting' || phase === 'checking' || phase === 'cutout')
        onWait({
          slot,
          phase,
          ...(typeof data?.position === 'number' ? { position: data.position } : {}),
          ...(typeof data?.seconds === 'number' ? { seconds: data.seconds } : {}),
        });
    } else if (part.type === 'data-site-art') {
      return siteArtSchema.parse(part.data);
    } else if (part.type === 'error') {
      throw new Error(part.errorText ?? 'drawing_unavailable');
    }
  }
  throw new Error('drawing_unavailable');
}

/** A data: URL as a file to upload. */
export async function dataUrlBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

export interface PaintDeps {
  paint: typeof paintOne;
  upload: (projectId: string, blob: Blob, name: string) => Promise<{ url: string }>;
  getPage: typeof getPage;
  saveOperations: typeof saveOperations;
  /** Whether the drawing is shown at all (not with less motion). */
  animate: () => boolean;
}

const paintDeps: PaintDeps = {
  paint: paintOne,
  upload: uploadMedia,
  getPage,
  saveOperations,
  animate: () =>
    typeof window === 'undefined' ||
    !(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.dataset.motion === 'reduced'
    ),
};

const nameOf = (slot: ArtSlot) => i18n.t(`editor.assistant.site.slots.${slot.slot}` as never);

/**
 * Paints the pictures of a site in their order (the opening scene first): those of a site the
 * snail made, or a ready-made site's pictures painted again for it. Each one is put into its
 * block (and the other places of the same picture): through the editor (one step to undo) when
 * its page is open, else saved to its page (`pageIds`, by the slot's page). Returns how many
 * were painted and how many failed.
 */
export async function paintSite(
  projectId: string,
  art: readonly ArtSlot[],
  pageIds: readonly string[],
  deps: PaintDeps = paintDeps,
): Promise<{ painted: number; failed: number }> {
  const controller = new AbortController();
  useSiteArt.setState({ controller, painted: 0, failed: 0, total: art.length, stopped: false });
  let painted = 0;
  let failed = 0;
  const slots = [...art];
  for (const [index, slot] of slots.entries()) {
    if (controller.signal.aborted) break;
    const name = nameOf(slot);
    useSiteArt.setState({ waiting: { slot, phase: 'queued' }, left: slots.length - index - 1 });
    announce(i18n.t('editor.assistant.site.paintingStarts', { name }));
    try {
      const art = await deps.paint(projectId, slot, controller.signal, (waiting) =>
        useSiteArt.setState({ waiting }),
      );
      const media = await deps.upload(
        projectId,
        await dataUrlBlob(art.image.dataUrl),
        `${slot.slot}.webp`,
      );
      const pageId = pageIds[slot.page];
      if (!pageId) throw new Error('page_missing');
      const editor = useEditorStore.getState();
      const open = editor.page?.id === pageId && !!editor.page;
      useSiteArt.setState({ waiting: null });
      // Drawn in front of people when its page is open, then put into its block.
      if (open && deps.animate())
        await new Promise<void>((resolve) =>
          useSiteArt.setState({ showing: { slot, art, name }, finished: resolve }),
        );
      useSiteArt.setState({ showing: null, finished: () => undefined });
      const now = useEditorStore.getState();
      const live = open && now.page?.id === pageId ? now.page : null;
      const loaded = live ? null : await deps.getPage(projectId, pageId);
      const page = live ?? loaded!.page;
      if (!findBlock(page, slot.blockId)) throw new Error('block_missing');
      // The other places of the picture only where they still are (a part left out has none).
      const operations = [{ blockId: slot.blockId, prop: slot.prop }, ...(slot.more ?? [])]
        .filter(({ blockId }) => findBlock(page, blockId))
        .map(({ blockId, prop }) => updateProps(blockId, prop, media.url));
      if (live) now.apply(operations, i18n.t('editor.assistant.site.paintedStep', { name }));
      else await deps.saveOperations(projectId, pageId, loaded!.version, operations);
      painted += 1;
      useSiteArt.setState({ painted });
      announce(i18n.t('editor.assistant.site.painted', { name }));
    } catch (error) {
      useSiteArt.setState({ waiting: null, showing: null });
      if (controller.signal.aborted) break;
      failed += 1;
      useSiteArt.setState({ failed });
      announce(
        i18n.t('editor.assistant.site.paintFailed', {
          name,
          reason: i18n.t(
            `editor.assistant.site.paintReasons.${
              error instanceof Error && /quota|busy/.test(error.message)
                ? 'busy'
                : error instanceof Error && /quality/.test(error.message)
                  ? 'quality'
                  : 'other'
            }` as never,
          ),
        }),
      );
    }
  }
  useSiteArt.setState({ waiting: null, left: 0, showing: null, controller: null });
  return { painted, failed };
}
