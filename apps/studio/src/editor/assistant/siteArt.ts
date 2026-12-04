import { announce } from '@ssb/a11y';
import { findBlock, type Operation, type Page } from '@ssb/schema';
import { create } from 'zustand';

import { uploadMedia } from '../../api/blog';
import { apiUrl } from '../../api/client';
import { getPage, saveOperations } from '../../api/pages';
import { i18n } from '../../i18n';
import { useEditorStore } from '../editorStore';
import { showApplied, showOver } from './BuildShow';
import { withoutLand } from './siteLand';
import { type ArtSlot, type SiteArt, siteArtSchema } from './siteParts';

const updateProps = (id: string, prop: string, url: string): Operation => ({
  type: 'updateProps',
  id,
  patch: { [prop]: url },
});

/**
 * The pictures of a site the snail made, painted together after the site is accepted (they wait
 * in the free queue of AI Horde side by side, many minutes): each is checked, and is drawn – one
 * after another – in front of people – the snail sketches it and colours it in over its place in the preview – before it
 * goes into its block (one step to undo). A picture that fails leaves its place as it was, and
 * the snail says so; nothing bad is ever shown.
 */

export interface ArtWaiting {
  slot: ArtSlot;
  phase: 'queued' | 'painting' | 'checking' | 'cutout';
  position?: number;
  seconds?: number;
  /** The model that paints it, as the snail's server calls it. */
  brush?: string;
}

/** Why a picture was not painted, as people are told. */
export type ArtReason = 'busy' | 'quality' | 'other';

/** A picture of the site on its way: for the gallery in the card of the site. */
export interface ArtPicture {
  slot: ArtSlot;
  state: 'waiting' | 'drawing' | 'done' | 'failed';
  waiting?: ArtWaiting;
  /** The finished picture. */
  url?: string;
  reason?: ArtReason;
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
  proposalId: string | null;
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
  /** Every picture of the run, in its order, and where it goes. */
  pictures: readonly ArtPicture[];
  place: { projectId: string; pageIds: readonly string[] } | null;
  stop(): void;
}

export const useSiteArt = create<SiteArtState>()((set, get) => ({
  source: null,
  proposalId: null,
  total: 0,
  stopped: false,
  waiting: null,
  left: 0,
  showing: null,
  finished: () => undefined,
  painted: 0,
  failed: 0,
  controller: null,
  pictures: [],
  place: null,
  stop: () => {
    get().controller?.abort();
    get().finished();
    set((state) => ({
      waiting: null,
      left: 0,
      showing: null,
      controller: null,
      stopped: true,
      pictures: state.pictures.map((picture) =>
        picture.state === 'waiting' || picture.state === 'drawing'
          ? { slot: picture.slot, state: 'failed' as const }
          : picture,
      ),
    }));
  },
}));

/** Changes one picture of the run, and what the status line says of the whole. */
function setPicture(index: number, change: Omit<ArtPicture, 'slot'>): void {
  useSiteArt.setState((state) => {
    const pictures = state.pictures.map((picture, at) =>
      at === index ? { slot: picture.slot, ...change } : picture,
    );
    const waiting = pictures.filter((picture) => picture.state === 'waiting');
    return {
      pictures,
      waiting: waiting[0]?.waiting ?? null,
      left: Math.max(0, waiting.length - 1),
    };
  });
}

export function artReason(error: unknown): ArtReason {
  const said = error instanceof Error ? error.message : '';
  if (/quota|busy|rate_limited|image_timeout/.test(said)) return 'busy';
  return /quality/.test(said) ? 'quality' : 'other';
}

/** Waits, or stops waiting when the painting is stopped. */
const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Error('stopped'));
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new Error('stopped'));
      },
      { once: true },
    );
  });

/**
 * Paints one picture of a site on the snail's own route, as a job: it starts it, then asks
 * every few seconds where it is (the place in the free queue goes to `onWait`) until the picture
 * comes. A picture waits many minutes, longer than a browser keeps one request open; a moment
 * without a connection is waited out. Stopped, the job is stopped too.
 */
export async function paintOne(
  projectId: string,
  slot: ArtSlot,
  signal: AbortSignal,
  onWait: (waiting: ArtWaiting) => void,
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
  pollMs = 3000,
): Promise<SiteArt> {
  const route = apiUrl(`/projects/${encodeURIComponent(projectId)}/assistant/art`);
  const started = await send(route, {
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
      ...(slot.reference ? { reference: slot.reference } : {}),
    }),
  });
  const problem = async (response: Response) =>
    ((await response.json().catch(() => ({}))) as { code?: string }).code ?? 'drawing_unavailable';
  if (!started.ok) throw new Error(await problem(started));
  const { id } = (await started.json()) as { id: string };
  const job = `${route}/${encodeURIComponent(id)}`;
  let missed = 0;
  try {
    for (;;) {
      await pause(pollMs, signal);
      const answer = await send(job, { credentials: 'include', signal }).catch(() => null);
      if (!answer?.ok) {
        if (answer?.status === 404) throw new Error('drawing_unavailable');
        // A moment without a connection: ask again, a few times.
        if ((missed += 1) > 5)
          throw new Error(answer ? await problem(answer) : 'drawing_unavailable');
        continue;
      }
      missed = 0;
      const state = (await answer.json()) as {
        state: string;
        progress?: Partial<ArtWaiting>;
        art?: unknown;
        code?: string;
      };
      if (state.state === 'done') return siteArtSchema.parse(state.art);
      if (state.state !== 'waiting') throw new Error(state.code ?? 'drawing_unavailable');
      const phase = state.progress?.phase;
      if (phase === 'queued' || phase === 'painting' || phase === 'checking' || phase === 'cutout')
        onWait({
          slot,
          phase,
          ...(typeof state.progress?.position === 'number'
            ? { position: state.progress.position }
            : {}),
          ...(typeof state.progress?.seconds === 'number'
            ? { seconds: state.progress.seconds }
            : {}),
          ...(typeof state.progress?.brush === 'string' ? { brush: state.progress.brush } : {}),
        });
    }
  } catch (error) {
    if (signal.aborted)
      void send(job, { method: 'DELETE', credentials: 'include' }).catch(() => undefined);
    throw error;
  }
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

/** The pictures are drawn in front of people one at a time, after the building is over. */
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = turn.then(() => showOver()).then(work);
  turn = mine.catch(() => undefined);
  return mine;
}

/** Where a finished picture goes: its block, and the other places of the same picture. */
function pictureOperations(page: Page, slot: ArtSlot, url: string): Operation[] {
  if (!findBlock(page, slot.blockId)) throw new Error('block_missing');
  // The other places of the picture only where they still are (a part left out has none).
  return [{ blockId: slot.blockId, prop: slot.prop }, ...(slot.more ?? [])]
    .filter(({ blockId }) => findBlock(page, blockId))
    .map(({ blockId, prop }) => {
      const operation = updateProps(blockId, prop, url);
      // A painted scene has its own depth: the layers of the drawn land go out with it.
      return prop === 'backdrop' ? withoutLand(page, operation) : operation;
    });
}

/** Paints one picture of the run and puts it in its place; false when it did not work. */
async function paintPicture(
  projectId: string,
  slot: ArtSlot,
  index: number,
  pageIds: readonly string[],
  signal: AbortSignal,
  deps: PaintDeps,
): Promise<boolean> {
  const name = nameOf(slot);
  setPicture(index, { state: 'waiting', waiting: { slot, phase: 'queued' } });
  try {
    const art = await deps.paint(projectId, slot, signal, (waiting) =>
      setPicture(index, { state: 'waiting', waiting }),
    );
    signal.throwIfAborted();
    const media = await deps.upload(
      projectId,
      await dataUrlBlob(art.image.dataUrl),
      `${slot.slot}.webp`,
    );
    const pageId = pageIds[slot.page];
    if (!pageId) throw new Error('page_missing');
    await inTurn(async () => {
      if (signal.aborted) throw new Error('stopped');
      const editor = useEditorStore.getState();
      const open = editor.page?.id === pageId && !!editor.page;
      setPicture(index, { state: 'drawing', url: media.url });
      // Drawn in front of people when its page is open, then put into its block.
      if (open && deps.animate())
        await new Promise<void>((resolve) =>
          useSiteArt.setState({ showing: { slot, art, name }, finished: resolve }),
        );
      signal.throwIfAborted();
      useSiteArt.setState({ showing: null, finished: () => undefined });
      const now = useEditorStore.getState();
      const live = open && now.page?.id === pageId ? now.page : null;
      const loaded = live ? null : await deps.getPage(projectId, pageId);
      const operations = pictureOperations(live ?? loaded!.page, slot, media.url);
      if (live) {
        // The brush paints it into its block in front of people.
        showApplied(
          `art:${slot.slot}:${slot.blockId}:${media.url}`,
          live,
          operations,
          i18n.language,
          i18n.t,
        );
        now.apply(operations, i18n.t('editor.assistant.site.paintedStep', { name }));
      } else await deps.saveOperations(projectId, pageId, loaded!.version, operations);
    });
    setPicture(index, { state: 'done', url: media.url });
    useSiteArt.setState((state) => ({ painted: state.painted + 1 }));
    announce(i18n.t('editor.assistant.site.painted', { name }));
    return true;
  } catch (error) {
    if (signal.aborted) return false;
    useSiteArt.setState({ showing: null });
    // While the studio is developed, why a picture failed is in the browser's console.
    if (import.meta.env.DEV) console.warn('site art failed:', slot.slot, String(error));
    const reason = artReason(error);
    setPicture(index, { state: 'failed', reason });
    useSiteArt.setState((state) => ({ failed: state.failed + 1 }));
    announce(
      i18n.t('editor.assistant.site.paintFailed', {
        name,
        reason: i18n.t(`editor.assistant.site.paintReasons.${reason}`),
      }),
    );
    return false;
  }
}

/**
 * Paints the pictures of a site, all at once: those of a site the snail made, or a ready-made
 * site's pictures painted again for it. Each one is put into its block (and the other places of
 * the same picture): through the editor (one step to undo) when its page is open, else saved to
 * its page (`pageIds`, by the slot's page). Returns how many were painted and how many failed.
 */
export async function paintSite(
  projectId: string,
  art: readonly ArtSlot[],
  pageIds: readonly string[],
  deps: PaintDeps = paintDeps,
): Promise<{ painted: number; failed: number }> {
  useSiteArt.getState().stop();
  const controller = new AbortController();
  useSiteArt.setState({
    controller,
    painted: 0,
    failed: 0,
    total: art.length,
    stopped: false,
    pictures: art.map((slot) => ({ slot, state: 'waiting' })),
    place: { projectId, pageIds },
  });
  announce(i18n.t('editor.assistant.site.paintingStarts', { count: art.length }));
  const done = await Promise.all(
    art.map((slot, index) =>
      paintPicture(projectId, slot, index, pageIds, controller.signal, deps),
    ),
  );
  if (useSiteArt.getState().controller === controller)
    useSiteArt.setState({ waiting: null, left: 0, showing: null, controller: null });
  const painted = done.filter(Boolean).length;
  return { painted, failed: controller.signal.aborted ? 0 : done.length - painted };
}

/** Paints one picture of the last run again (it failed, or people want another). */
export async function repaint(index: number, deps: PaintDeps = paintDeps): Promise<boolean> {
  const { pictures, place, controller } = useSiteArt.getState();
  const picture = pictures[index];
  if (!picture || !place || picture.state === 'waiting' || picture.state === 'drawing')
    return false;
  const own = controller ?? new AbortController();
  useSiteArt.setState({ controller: own, stopped: false });
  announce(i18n.t('editor.assistant.site.paintingAgain', { name: nameOf(picture.slot) }));
  const done = await paintPicture(
    place.projectId,
    picture.slot,
    index,
    place.pageIds,
    own.signal,
    deps,
  );
  if (!controller && useSiteArt.getState().controller === own)
    useSiteArt.setState({ controller: null });
  return done;
}
