import { findBlock, checkOp, type Page } from '@ssb/schema';
import { registry, siteFontIds } from '@ssb/blocks';
import { announce } from '@ssb/a11y';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { SiteData } from '../../api/pages';
import { blockName } from '../blockLabels';
import { uncertainIds } from '../review/uncertain';
import { useEditorStore } from '../editorStore';
import { useVisitor } from '../visitor/visitorStore';
import {
  type BlockBox,
  type OverlayTarget,
  parsePreviewMessage,
  type StudioMessage,
  studioSource,
} from './bridge';
import { lessMotion } from '../../art/snail/motion';
import { BuildFinale, tourMs } from '../assistant/BuildFinale';
import { BuildShowCursor } from '../assistant/BuildShow';
import { useBuildShow } from '../assistant/buildShowFrames';
import { useSiteArt } from '../assistant/siteArt';
import { PreviewDropLayer } from './PreviewDropLayer';
import { SiteBlueprint } from './SiteBlueprint';
import { SiteSketchOverlay } from './SiteSketchOverlay';
import { previewDocument, renderPayload } from './previewDocument';
import { previewFontCss } from './previewFonts';

type Outgoing = StudioMessage extends infer M
  ? M extends unknown
    ? Omit<M, 'source'>
    : never
  : never;

function overlayTarget(page: Page, id: string | null, language: string): OverlayTarget | null {
  const block = id ? findBlock(page, id)?.block : undefined;
  return block ? { id: block.id, label: blockName(block, language) } : null;
}

/**
 * The live preview: the page rendered by @ssb/blocks inside a sandboxed iframe. The first
 * document comes once per page; every change after that is sent as a message, so the frame
 * never reloads and keeps its scroll position.
 */
export function PreviewFrame({
  page,
  site,
  proposed,
  proposedBy = 'assistant',
  busy = false,
  ink = null,
  layer = null,
}: {
  page: Page;
  site: SiteData;
  /** Blocks an assistant's proposal adds or changes; `page` then shows the proposal (A18). */
  proposed?: readonly string[];
  /** Who shows the changed blocks: an assistant's proposal, or the time machine. */
  proposedBy?: 'assistant' | 'history';
  /** The snail is building in the preview: what is in view is not the page, so no editing. */
  busy?: boolean;
  /** The part the snail inks in now, and the layer of a scene it paints in now. */
  ink?: string | null;
  layer?: { id: string; layer: string } | null;
}) {
  const { t, i18n } = useTranslation();
  const selectedId = useEditorStore((state) => state.selectedBlockId);
  const hoveredId = useEditorStore((state) => state.hoveredBlockId);
  const selectBlock = useEditorStore((state) => state.selectBlock);
  const hoverBlock = useEditorStore((state) => state.hoverBlock);
  const visitorMode = useVisitor((state) => state.mode);
  const spotlight = useVisitor((state) => state.spotlight);
  const setTargets = useVisitor((state) => state.setTargets);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const editingBase = useRef<{ id: string; text: unknown } | null>(null);
  const lastSelected = useRef<string | null>(null);
  const [frame, setFrame] = useState<{ pageId: string; html: string } | null>(null);
  const [readyPageId, setReadyPageId] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<readonly BlockBox[]>([]);

  // A new document only when another page is opened (derived state, set during render).
  if (frame?.pageId !== page.id) {
    setFrame({ pageId: page.id, html: previewDocument(page, site) });
  }
  const framePageId = frame?.pageId ?? null;
  const ready = readyPageId !== null && readyPageId === page.id;

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      // The frame is sandboxed (its origin is "null"), so check where the message comes from.
      if (!frameRef.current || event.source !== frameRef.current.contentWindow) return;
      const message = parsePreviewMessage(event.data);
      if (message?.type === 'ready') setReadyPageId(framePageId);
      else if (message?.type === 'hover') hoverBlock(message.blockId);
      else if (message?.type === 'select') selectBlock(message.blockId);
      else if (message?.type === 'edit-start') {
        const block = findBlock(useEditorStore.getState().page ?? page, message.blockId)?.block;
        editingBase.current =
          block && ['heading', 'text'].includes(block.type)
            ? { id: block.id, text: block.props.text }
            : null;
        selectBlock(message.blockId);
      } else if (message?.type === 'edit-commit') {
        const state = useEditorStore.getState();
        const baseline = editingBase.current;
        editingBase.current = null;
        const current = state.page && findBlock(state.page, message.blockId)?.block;
        const op = {
          type: 'updateProps' as const,
          id: message.blockId,
          patch: { text: message.text.trim() },
        };
        if (
          state.page &&
          current &&
          baseline?.id === current.id &&
          baseline.text === current.props.text &&
          !proposed?.length &&
          !busy &&
          !checkOp(state.page, op, registry)
        ) {
          if (current.props.text !== op.patch.text)
            state.apply([op], t('changed', { ns: 'workspace' }));
        } else announce(t('invalidTarget', { ns: 'workspace' }));
        if (state.page)
          frameRef.current?.contentWindow?.postMessage(
            {
              source: studioSource,
              type: 'render',
              ...renderPayload(useEditorStore.getState().page!, site),
            },
            '*',
          );
      } else if (message?.type === 'layout') setBoxes(message.blocks);
      else if (message?.type === 'targets') setTargets(message.items);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [framePageId, hoverBlock, selectBlock, setTargets, page, site, proposed, busy, t]);

  const post = useCallback(
    (message: Outgoing) =>
      frameRef.current?.contentWindow?.postMessage({ source: studioSource, ...message }, '*'),
    [],
  );

  // Every change re-renders the whole page in the frame: simple, and fast enough so far.
  useEffect(() => {
    if (ready)
      post({
        type: 'render',
        ...renderPayload(page, site),
        ...(ink ? { ink } : {}),
        ...(layer ? { layer } : {}),
      });
  }, [ready, page, site, ink, layer, post]);

  // Before the snail draws a picture, its place comes into view.
  const drawn = useSiteArt((state) => state.showing?.slot.blockId ?? null);
  useEffect(() => {
    if (ready && drawn) post({ type: 'look', id: drawn, smooth: !lessMotion() });
  }, [ready, drawn, post]);

  // A whole site is built: people are shown around it.
  const finale = useBuildShow((state) => state.finale);
  useEffect(() => {
    if (!ready) return;
    post({ type: 'tour', ms: finale && !lessMotion() ? tourMs : 0 });
  }, [ready, finale, post]);

  // Web fonts load in the studio and go to the frame as data: URLs (it may not fetch them): the
  // theme's two, and a handwriting font when a heading of the page has a handwritten word.
  const fontIds = siteFontIds(site.tokens, [page], registry).join(' ');
  useEffect(() => {
    if (!ready) return;
    let current = true;
    void previewFontCss(fontIds.split(' ')).then((css) => {
      if (current) post({ type: 'fonts', css });
    });
    return () => {
      current = false;
    };
  }, [ready, fontIds, post]);

  // The page as one kind of visitor sees it (none: as it is).
  useEffect(() => {
    if (ready) post({ type: 'simulate', mode: visitorMode });
  }, [ready, visitorMode, post]);

  useEffect(() => {
    if (!ready) return;
    const reveal = selectedId !== lastSelected.current;
    lastSelected.current = selectedId;
    post({
      type: 'highlight',
      selected: overlayTarget(page, selectedId, i18n.language),
      // Where a visitor is now (read aloud, or reached with Tab) shows over the hover.
      hovered: spotlight
        ? overlayTarget(page, spotlight, i18n.language) && {
            id: spotlight,
            label: t('visitor.spotlight', {
              name: overlayTarget(page, spotlight, i18n.language)?.label ?? '',
            }),
          }
        : overlayTarget(page, hoveredId, i18n.language),
      uncertain: uncertainIds(page).map((id) => ({
        id,
        label: t('editor.review.previewLabel', {
          name: overlayTarget(page, id, i18n.language)?.label ?? '',
        }),
      })),
      proposed: (proposed ?? []).map((id) => ({
        id,
        label: t(
          proposedBy === 'history'
            ? 'editor.timeMachine.changedLabel'
            : 'editor.assistant.previewLabel',
          {
            name: overlayTarget(page, id, i18n.language)?.label ?? '',
          },
        ),
      })),
      reveal,
      ...(busy && !lessMotion() ? { smooth: true } : {}),
    });
  }, [
    ready,
    page,
    selectedId,
    hoveredId,
    spotlight,
    proposed,
    proposedBy,
    busy,
    i18n.language,
    post,
    t,
  ]);

  return (
    <div className="editor-preview__stage">
      <iframe
        ref={frameRef}
        key={framePageId}
        title={t('editor.previewFrameTitle', { title: page.title })}
        srcDoc={frame?.html}
        // Scripts run (the bridge), but the page gets its own origin: no access to the studio.
        sandbox="allow-scripts"
        className="editor-preview__iframe"
      />
      {/* No dragging while a proposal is shown: the blocks in view are not the page's yet. */}
      <PreviewDropLayer boxes={ready && !proposed?.length && !busy ? boxes : []} />
      {/* The snail's cursor while it builds in front of people. */}
      <div className="build-show-layer">
        <BuildShowCursor boxes={ready ? boxes : []} />
      </div>
      <BuildFinale />
      {/* While the snail thinks of a site: its plan, sketched on paper. */}
      <SiteBlueprint />
      {/* The snail draws a picture of the site over its place before it goes in. */}
      <div className="site-sketch-layer">
        <SiteSketchOverlay boxes={ready ? boxes : []} />
      </div>
    </div>
  );
}
