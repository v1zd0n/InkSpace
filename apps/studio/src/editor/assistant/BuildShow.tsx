import { announce } from '@ssb/a11y';
import type { Operation, Page } from '@ssb/schema';
import type { TFunction } from 'i18next';
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { lessMotion } from '../../art/snail/motion';
import { Snail } from '../../art/snail/Snail';
import { useEditorStore } from '../editorStore';
import type { BlockBox } from '../preview/bridge';
import { useAssistantStore } from './assistantStore';
import {
  type CursorTarget,
  expandInserts,
  frameChanged,
  framePage,
  inkedBlock,
  paintedLayer,
  rebuildOperations,
  type ShowFrame,
  type StepKind,
  useBuildShow,
} from './buildShowFrames';
import { describeProposal, previewProposal } from './proposal';

/** What the preview shows of a frame: the page, the blocks outlined and how the new part comes. */
export interface ShownFrame {
  page: Page;
  changed: string[];
  /** The part that is inked in now, and the layer of a scene that is painted in now. */
  ink: string | null;
  layer: { id: string; layer: string } | null;
}

/** The frame shown now, or null while no show plays. */
export function useShowFrame(page: Page | null): ShownFrame | null {
  const show = useBuildShow((state) => state.show);
  return useMemo(() => {
    if (!show || !page || show.pageId !== page.id) return null;
    const frame = show.frames[show.index]!;
    try {
      return {
        page: framePage(show.base, show.ops, frame),
        changed: frameChanged(show.ops, frame),
        ink: frame.still ? null : inkedBlock(show.ops, frame),
        layer: frame.still ? null : paintedLayer(show.ops, frame),
      };
    } catch {
      return null;
    }
  }, [show, page]);
}

/**
 * After the snail made a whole site: its home page, open in the editor, is built again in front
 * of people, block by block, from a page without blocks (only the frames; the page is saved).
 */
export function showSiteBuilt(proposalId: string, language: string, t: TFunction): void {
  const page = useEditorStore.getState().page;
  if (!page?.root.children.length) return;
  const { base, ops } = rebuildOperations(page);
  useBuildShow.getState().start(
    {
      id: `site:${proposalId}`,
      pageId: page.id,
      base,
      ops,
      sentences: describeProposal(base, ops, language, t, 'editor.assistant.show.ops'),
    },
    lessMotion(),
  );
}

/** Plays the building of a site once more, as it was the first time. */
export function replaySite(proposalId: string, language: string, t: TFunction): void {
  const { show, cancel } = useBuildShow.getState();
  if (show) cancel();
  showSiteBuilt(proposalId, language, t);
}

/** Comes when no show plays and nobody is shown around (at once when there is none). */
export function showOver(): Promise<void> {
  const free = () => {
    const { show, finale } = useBuildShow.getState();
    return !show && !finale;
  };
  if (free()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useBuildShow.subscribe(() => {
      if (!free()) return;
      stop();
      resolve();
    });
  });
}

/** Says the step that starts now, and when the show ends. */
export function stepAnnouncement(
  frames: readonly ShowFrame[],
  index: number,
  sentences: readonly string[],
): { step: number; total: number; text: string } | null {
  const frame = frames[index];
  if (!frame || (index > 0 && frames[index - 1]!.step === frame.step)) return null;
  return { step: frame.step + 1, total: sentences.length, text: sentences[frame.step] ?? '' };
}

/**
 * Starts the show of a proposal when the assistant shows it in the preview (once per proposal),
 * on the page it was made for. Only where the preview shows proposals (the blocks view).
 */
export function ProposalShowStarter({ page }: { page: Page | null }) {
  const { t, i18n } = useTranslation();
  const shown = useAssistantStore((state) => state.shown);
  useEffect(() => {
    const store = useBuildShow.getState();
    if (!shown || !page || shown.pageId !== page.id || store.played.includes(shown.id)) return;
    if (!previewProposal(page, shown.operations, shown.scope)) return;
    // A new section is assembled piece by piece; the result is the same page.
    const ops = expandInserts(shown.operations);
    store.start(
      {
        id: shown.id,
        pageId: page.id,
        base: page,
        ops,
        sentences: describeProposal(page, ops, i18n.language, t, 'editor.assistant.show.ops'),
      },
      lessMotion(),
    );
    // Only a new proposal starts a show; the page changing under it does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);
  return null;
}

/**
 * The snail's change is being put into the page (`base` is the page before it): it is played
 * in front of people in whatever view is open, unless they watched it already as a proposal. A
 * proposal's show still running goes on as the show of the change. `endText` is said at the end
 * instead of "Готово".
 */
export function showApplied(
  id: string,
  base: Page,
  operations: readonly Operation[],
  language: string,
  t: TFunction,
  endText?: string,
): void {
  const store = useBuildShow.getState();
  const running = store.show;
  if (running?.id === id) {
    useBuildShow.setState({ show: { ...running, id: `apply:${id}`, endText } });
    return;
  }
  // Already watched as a proposal, or another show is playing (it is not cut off).
  if (store.played.includes(id) || store.played.includes(`apply:${id}`) || running) return;
  const ops = expandInserts(operations);
  store.start(
    {
      id: `apply:${id}`,
      pageId: base.id,
      base,
      ops,
      sentences: describeProposal(base, ops, language, t, 'editor.assistant.show.ops'),
      endText,
    },
    lessMotion(),
  );
}

/** Whether a show belongs to a proposal still waiting for Accept (not to a change made). */
const isProposalShow = (id: string) => !id.includes(':');

/**
 * Plays the show in every view of the editor: moves to the next frame on a timer (faster with
 * the speed), says each step as it starts and the end, and stops quietly when its proposal is
 * decided or another page opens.
 */
export function BuildShowPlayer() {
  const { t } = useTranslation();
  const shown = useAssistantStore((state) => state.shown);
  const pageId = useEditorStore((state) => state.page?.id ?? null);
  const show = useBuildShow((state) => state.show);
  const speed = useBuildShow((state) => state.speed);

  // A proposal decided (or put away) ends its show; so does another page.
  useEffect(() => {
    const current = useBuildShow.getState().show;
    if (!current) return;
    if (
      (isProposalShow(current.id) && shown?.id !== current.id) ||
      (pageId && pageId !== current.pageId)
    )
      useBuildShow.getState().cancel();
  }, [shown, pageId]);

  // A change being shown that is undone, or changed again, is not the page any more: the show
  // ends quietly (counted by the steps of the history, which saving does not touch).
  const steps = useEditorStore((state) => state.history.past.length);
  const seen = useRef<{ id: string; steps: number } | null>(null);
  useEffect(() => {
    const current = useBuildShow.getState().show;
    if (!current || isProposalShow(current.id)) return;
    if (seen.current?.id !== current.id) seen.current = { id: current.id, steps };
    else if (seen.current.steps !== steps) useBuildShow.getState().cancel();
  }, [show?.id, steps]);

  // Each step is said as it starts.
  const index = show?.index;
  const showId = show?.id;
  useEffect(() => {
    const current = useBuildShow.getState().show;
    if (!current) return;
    const said = stepAnnouncement(current.frames, current.index, current.sentences);
    if (said) announce(t('editor.assistant.show.step', said));
  }, [index, showId, t]);

  // The end is said once, whether the show ran out or was skipped (not when its proposal was
  // decided: that is said by the chat).
  const playing = useRef<{ count: number; endText?: string } | null>(null);
  useEffect(() => {
    if (show) playing.current = { count: show.sentences.length, endText: show.endText };
    else if (playing.current) {
      if (useBuildShow.getState().ended === 'done')
        announce(
          playing.current.endText ??
            t('editor.assistant.show.done', { count: playing.current.count }),
        );
      playing.current = null;
    }
  }, [show, t]);

  // The timer to the next frame.
  useEffect(() => {
    if (!show) return;
    const frame = show.frames[show.index]!;
    const timer = setTimeout(() => useBuildShow.getState().next(), frame.duration / speed);
    return () => clearTimeout(timer);
  }, [show, speed]);

  return null;
}

/**
 * While the snail builds: where it is in words, and buttons to make it faster or show all at once
 * (reached with Tab; Escape in the bar shows all too).
 */
export function BuildShowBar() {
  const { t } = useTranslation();
  const show = useBuildShow((state) => state.show);
  const speed = useBuildShow((state) => state.speed);
  if (!show) return null;
  const frame = show.frames[show.index]!;
  const escape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    useBuildShow.getState().stop();
  };
  return (
    <section aria-label={t('editor.assistant.show.region')} className="build-show-bar">
      <p className="build-show-bar__status">
        {t('editor.assistant.show.status', {
          step: frame.step + 1,
          total: show.sentences.length,
          kind: t(`editor.assistant.show.kind.${frame.kind}`),
        })}
      </p>
      <button
        type="button"
        className="button button--small"
        onKeyDown={escape}
        onClick={() => {
          const next = useBuildShow.getState().faster();
          announce(t('editor.assistant.show.speedSaid', { speed: next }));
        }}
      >
        {t('editor.assistant.show.faster', { speed })}
      </button>
      <button
        type="button"
        className="button button--small button--primary"
        onKeyDown={escape}
        onClick={() => useBuildShow.getState().stop()}
      >
        {t('editor.assistant.show.skip')}
      </button>
    </section>
  );
}

/**
 * Where the cursor of a frame stands: at its target, else where it stood before (a block not
 * laid out yet, or just removed), else at the top of the page.
 */
export function showPoint(
  frames: readonly ShowFrame[],
  index: number,
  boxes: readonly BlockBox[],
): { x: number; y: number } {
  for (let at = index; at >= 0; at--) {
    const frame = frames[at];
    const point = frame && cursorPoint(frame.cursor, boxes);
    if (point) return point;
  }
  return { x: 48, y: 24 };
}

/** Where the cursor stands for a target, in the preview's pixels. */
export function cursorPoint(
  target: CursorTarget,
  boxes: readonly BlockBox[],
): { x: number; y: number } | null {
  if (!target.id) return { x: 48, y: 24 };
  const box = boxes.find((item) => item.id === target.id);
  if (!box) return null;
  const x = box.x + Math.min(box.width / 2, 160);
  const y =
    target.edge === 'top'
      ? box.y + 8
      : target.edge === 'bottom'
        ? box.y + box.height
        : box.y + Math.min(box.height / 2, 80);
  return { x, y };
}

const cursorPaths: Record<StepKind, string> = {
  // An arrow.
  add: 'M3 2 L3 21 L8 16 L11.5 23 L14.5 21.6 L11 15 L18 15 Z',
  tune: 'M3 2 L3 21 L8 16 L11.5 23 L14.5 21.6 L11 15 L18 15 Z',
  remove: 'M3 2 L3 21 L8 16 L11.5 23 L14.5 21.6 L11 15 L18 15 Z',
  // A text cursor.
  type: 'M8 2 H16 M12 2 V22 M8 22 H16',
  // A brush.
  paint:
    'M20 2 C17 4 12 9 10 12 L12.5 14.5 C15.5 12.5 20.5 7.5 22 4.5 Z M9 13 C6 13 5 15 4.5 17.5 C4 20 3 21 2 21.5 C5.5 22.5 10 21.5 11.5 16 Z',
  // An open hand.
  move: 'M7 11 V5.5 a1.5 1.5 0 0 1 3 0 V10 V4 a1.5 1.5 0 0 1 3 0 V10 V5 a1.5 1.5 0 0 1 3 0 V11 V8 a1.5 1.5 0 0 1 3 0 V15 c0 4 -3 7 -7 7 c-3 0 -5 -1.5 -6.5 -4 L3 13.5 a1.6 1.6 0 0 1 2.7 -1.7 Z',
};

/** The snail's crew: one cursor for each kind of work, always a few of them. */
const crewOrder: readonly StepKind[] = ['add', 'type', 'paint', 'move', 'tune', 'remove'];

/** The kinds of work in a show (in the order they come), with more helpers up to four. */
export function crewKinds(frames: readonly ShowFrame[]): StepKind[] {
  const kinds: StepKind[] = [];
  for (const frame of frames) if (!kinds.includes(frame.kind)) kinds.push(frame.kind);
  for (const kind of crewOrder) if (kinds.length < 4 && !kinds.includes(kind)) kinds.push(kind);
  return kinds;
}

/** Where the waiting cursors stand around the working one, in pixels on the screen. */
const waitingSpots: readonly { x: number; y: number }[] = [
  // Mostly to the right and below, clear of the worker's label and of the page's left edge.
  { x: -56, y: 66 },
  { x: 156, y: -44 },
  { x: 64, y: 104 },
  { x: 196, y: 52 },
  { x: -36, y: -72 },
];

/** Each cursor of the crew: the working one at the work, the others waiting near it. */
export function crewPlaces(
  kinds: readonly StepKind[],
  active: StepKind,
): { kind: StepKind; active: boolean; offset: { x: number; y: number } }[] {
  let waiting = 0;
  return kinds.map((kind) =>
    kind === active
      ? { kind, active: true, offset: { x: 0, y: 0 } }
      : { kind, active: false, offset: waitingSpots[waiting++ % waitingSpots.length]! },
  );
}

/** Whether a frame is the moment the work is done (a click: the block lands, the colour goes on). */
export function isActFrame(frame: ShowFrame): boolean {
  return frame.partial === null && frame.applied === frame.step + 1;
}

/**
 * The snail's crew over the preview, as in a room where several people build one site: a cursor
 * for each kind of work with its name. The one whose work it is glides to the block, does it
 * (with a click where it lands) and shows what it does, with a frame around the block; the
 * others wait near it, bobbing, and follow it a moment later. Decoration for the eyes (hidden
 * from screen readers): each step is said in words. With less motion nothing glides or bobs.
 */
export function BuildShowCursor({ boxes }: { boxes: readonly BlockBox[] }) {
  const { t } = useTranslation();
  const show = useBuildShow((state) => state.show);
  const speed = useBuildShow((state) => state.speed);
  const frames = show?.frames;
  const kinds = useMemo(() => (frames ? crewKinds(frames) : []), [frames]);
  if (!show) return null;
  const frame = show.frames[show.index]!;
  const point = showPoint(show.frames, show.index, boxes);
  const still = frame.still || lessMotion();
  const box = frame.cursor.id ? boxes.find((item) => item.id === frame.cursor.id) : undefined;
  const glide = Math.round(550 / speed);
  return (
    <div aria-hidden="true" className="build-show-crew" data-still={still}>
      {box && (
        <div
          className="build-show-select"
          data-kind={frame.kind}
          style={{
            left: `${box.x}px`,
            top: `${box.y}px`,
            width: `${box.width}px`,
            height: `${box.height}px`,
            transitionDuration: `${glide}ms`,
          }}
        >
          <span className="build-show-select__handle build-show-select__handle--nw" />
          <span className="build-show-select__handle build-show-select__handle--ne" />
          <span className="build-show-select__handle build-show-select__handle--sw" />
          <span className="build-show-select__handle build-show-select__handle--se" />
        </div>
      )}
      {isActFrame(frame) && !still && (
        <span
          key={show.index}
          className="build-show-ripple"
          data-kind={frame.kind}
          style={{ left: `${point.x}px`, top: `${point.y}px` }}
        />
      )}
      {!still && (
        <SnailAtWork frames={show.frames} index={show.index} boxes={boxes} glide={glide} />
      )}
      {crewPlaces(kinds, frame.kind).map(({ kind, active, offset }, order) => (
        <div
          key={kind}
          className="build-show-cursor"
          data-kind={kind}
          data-active={active}
          data-still={still}
          style={
            {
              // Its place on the screen, the same size however small the preview is shown.
              transform: `translate(calc(${point.x}px + ${offset.x}px / var(--preview-scale, 1)), calc(${point.y}px + ${offset.y}px / var(--preview-scale, 1))) scale(calc(1 / var(--preview-scale, 1)))`,
              '--show-glide': `${active ? glide : Math.round(glide * 1.7)}ms`,
              '--show-delay': `${active ? 0 : 90 * (order + 1)}ms`,
              '--show-bob': `${order * 0.37}s`,
            } as CSSProperties
          }
        >
          <span className="build-show-cursor__body">
            <svg viewBox="0 0 24 24" width="28" height="28" className="build-show-cursor__icon">
              <path d={cursorPaths[kind]} />
            </svg>
            <span className="build-show-cursor__label">
              {active
                ? t(`editor.assistant.show.kind.${kind}`)
                : t(`editor.assistant.show.crew.${kind}`)}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The way from one place to the next, as a slow snail goes: a soft bend, not a straight line. */
export function trailPath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const bend = Math.min(90, Math.hypot(dx, dy) * 0.22);
  const length = Math.hypot(dx, dy) || 1;
  const [mx, my] = [
    (from.x + to.x) / 2 - (dy / length) * bend,
    (from.y + to.y) / 2 + (dx / length) * bend,
  ];
  return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}Q${mx.toFixed(1)} ${my.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
}

/** The places the snail has been to, the last ones first: where each step's work was. */
export function snailStops(
  frames: readonly ShowFrame[],
  index: number,
  boxes: readonly BlockBox[],
): { x: number; y: number }[] {
  const stops: { x: number; y: number }[] = [];
  let step = -1;
  for (let at = index; at >= 0 && stops.length < 4; at -= 1) {
    const frame = frames[at]!;
    if (frame.step === step) continue;
    step = frame.step;
    stops.push(showPoint(frames, at, boxes));
  }
  return stops;
}

/** Where the snail sits while it works: beside the block, clear of its words. */
export function snailSeat(
  here: { x: number; y: number },
  box: Pick<BlockBox, 'x' | 'y' | 'width' | 'height'> | undefined,
): { x: number; y: number } {
  if (!box) return { x: Math.max(here.x, 190), y: Math.max(here.y, 120) };
  return {
    // Wide parts: near the right end, where the words seldom are.
    x: Math.max(190, box.width > 700 ? box.x + box.width * 0.86 : box.x + box.width + 150),
    y: Math.max(120, box.y + Math.min(box.height * 0.5, 190)),
  };
}

/**
 * The snail leads its crew: it crawls from part to part of the site and leaves a trail of ink,
 * wet behind it and drying further back.
 */
function SnailAtWork({
  frames,
  index,
  boxes,
  glide,
}: {
  frames: readonly ShowFrame[];
  index: number;
  boxes: readonly BlockBox[];
  glide: number;
}) {
  const stops = snailStops(frames, index, boxes);
  const [here, before] = stops;
  if (!here) return null;
  const box = boxes.find((item) => item.id === frames[index]!.cursor.id);
  const seat = snailSeat(here, box);
  const left = before !== undefined && here.x < before.x - 8;
  return (
    <>
      <svg className="snail-trail">
        {stops.slice(0, -1).map((stop, at) => (
          <path
            key={`${frames[index]!.step - at}`}
            className="snail-trail__ink"
            data-age={at}
            pathLength={1}
            d={trailPath(stops[at + 1]!, stop)}
          />
        ))}
      </svg>
      <div
        className="snail-at-work"
        data-left={left}
        style={{
          transform: `translate(${seat.x}px, ${seat.y}px) scale(calc(1 / var(--preview-scale, 1)))`,
          transitionDuration: `${Math.round(glide * 1.3)}ms`,
        }}
      >
        <Snail
          play={[isActFrame(frames[index]!) ? 'paint' : 'crawl']}
          className="snail-at-work__snail"
        />
      </div>
    </>
  );
}
