import { announce } from '@ssb/a11y';
import { findBlock } from '@ssb/schema';
import { Palette, PenLine } from 'lucide-react';
import { type CSSProperties, useId, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { mainContentId } from '../components/SkipLink';
import { HelpLink } from '../help/HelpLink';
import { SelectionTools } from '../workspace/SelectionTools';
import { Tabs } from '../components/Tabs';
import { ProposalShowStarter, useShowFrame } from './assistant/BuildShow';
import { useShownProposal } from './assistant/useShownProposal';
import { VoicePanel } from './voice/VoiceControl';
import { useSettingsTab } from './voice/voiceStore';
import { blockName } from './blockLabels';
import { EditorPrefsPanel } from './EditorPrefsPanel';
import type { EditorMode } from './editorMode';
import { deviceHeights, deviceWidths, useEditorStore } from './editorStore';
import { LayersTree } from './layers/LayersTree';
import { BlockLibrary } from './library/BlockLibrary';
import { MoveControls } from './move/MoveControls';
import { PreviewFrame } from './preview/PreviewFrame';
import { previewScale, useElementSize } from './preview/previewScale';
import { PropertiesPanel } from './properties/PropertiesPanel';
import { ReviewBox, UncertainNotice } from './review/Review';
import { ThemePanel } from './theme/ThemePanel';
import { TimeMachine, useTimeMachine } from './TimeMachine';
import { pageAtStep } from './historySteps';
import { VisitorView } from './visitor/VisitorView';

/** The layers tree (A3) and the block library, in the "Блокове" section. */
export function BlocksContent({ labelledBy }: { labelledBy: string }) {
  const { t } = useTranslation();
  const hasBlocks = useEditorStore((state) => (state.page?.root.children.length ?? 0) > 0);

  return (
    <Tabs
      labelledBy={labelledBy}
      tabs={[
        {
          id: 'layers',
          label: t('editor.tabs.layers'),
          content: hasBlocks ? (
            <>
              <UncertainNotice />
              <MoveControls />
              <LayersTree />
            </>
          ) : (
            <p className="empty-state">{t('editor.layersEmpty')}</p>
          ),
        },
        {
          id: 'add-block',
          label: t('editor.tabs.addBlock'),
          content: <BlockLibrary />,
        },
      ]}
    />
  );
}

/**
 * Centre: the live preview of the page. The page is laid out at the chosen device's real size
 * (so the site's media queries match the device) and shrunk to fit the space when needed.
 */
export function PreviewArea() {
  const { t } = useTranslation();
  const device = useEditorStore((state) => state.device);
  const page = useEditorStore((state) => state.page);
  const site = useEditorStore((state) => state.site);
  const headingId = useId();
  const areaRef = useRef<HTMLDivElement>(null);
  const width = deviceWidths[device];
  const height = deviceHeights[device];
  const available = useElementSize(areaRef);
  const scale = previewScale(available.width, width, available.height, height);
  const proposal = useShownProposal(page);
  // While the snail builds, the preview shows the frame of its show instead.
  const showFrame = useShowFrame(page);
  const timeOpen = useTimeMachine((state) => state.open);
  const timeStep = useTimeMachine((state) => state.step);
  const history = useEditorStore((state) => state.history);
  // The page at another step of its history, while the time machine shows one.
  const atStep = useMemo(() => {
    if (!page || !site || !timeOpen || timeStep === null) return null;
    try {
      return pageAtStep(page, site.tokens, history, timeStep);
    } catch {
      return null;
    }
  }, [page, site, timeOpen, timeStep, history]);

  return (
    <main id={mainContentId} tabIndex={-1} aria-labelledby={headingId} className="editor-preview">
      <h2 id={headingId} className="visually-hidden">
        {t('editor.preview')}
      </h2>
      <p className="editor-preview__size">
        {t('editor.previewSize', {
          device: t(`editor.device.${device}`),
          width,
          percent: Math.round(scale * 100),
        })}
      </p>
      <SelectionTools />
      <ProposalShowStarter page={page} />
      {proposal && <p className="editor-preview__proposal">{t('editor.assistant.previewNote')}</p>}
      <div ref={areaRef} className="editor-preview__frame" data-device={device}>
        <div
          className="editor-preview__viewport"
          style={{ width: `${width * scale}px`, height: `${height * scale}px` }}
        >
          <div
            className="editor-preview__scaler"
            style={
              {
                width: `${width}px`,
                height: `${height}px`,
                transform: scale < 1 ? `scale(${scale})` : undefined,
                '--preview-scale': scale,
              } as CSSProperties
            }
          >
            {page && site ? (
              <PreviewFrame
                page={atStep?.page ?? showFrame?.page ?? proposal?.page ?? page}
                site={atStep ? { ...site, tokens: atStep.tokens } : site}
                proposed={atStep?.changed ?? showFrame?.changed ?? proposal?.changed}
                proposedBy={atStep ? 'history' : 'assistant'}
                busy={!!showFrame}
                ink={showFrame?.ink ?? null}
                layer={showFrame?.layer ?? null}
              />
            ) : (
              <p className="empty-state">{t('editor.previewEmpty')}</p>
            )}
          </div>
        </div>
      </div>
      {timeOpen && <TimeMachine />}
    </main>
  );
}

/**
 * The way from a selected block to drawing on it: the sketch (new blocks drawn right there) and
 * the painting over it, on the same site, which opens where the block is.
 */
function DrawHere({ onMode }: { onMode(mode: EditorMode): void }) {
  const { t } = useTranslation();
  const go = (mode: EditorMode) => {
    onMode(mode);
    announce(t(`editor.mode.announce.${mode}`));
  };
  return (
    <div className="draw-here">
      <button type="button" className="button button--small" onClick={() => go('sketch')}>
        <PenLine className="icon" aria-hidden="true" />
        {t('editor.drawHere.sketch')}
      </button>
      <button type="button" className="button button--small" onClick={() => go('paint')}>
        <Palette className="icon" aria-hidden="true" />
        {t('editor.drawHere.paint')}
      </button>
    </div>
  );
}

/**
 * Settings of the selected block (A4), the theme of the whole site (A9), the assistant (A18),
 * voice control (A20) and how a visitor meets the page, in the "Настройки" section.
 */
export function SettingsContent({
  labelledBy,
  onMode,
  projectId,
}: {
  labelledBy: string;
  /** Switches the editor's mode, for drawing on the selected block; none, no such way. */
  onMode?: ((mode: EditorMode) => void) | undefined;
  /** The open project, for the way to its management; none, no such way. */
  projectId?: string | undefined;
}) {
  const { t, i18n } = useTranslation();
  const page = useEditorStore((state) => state.page);
  const selectedId = useEditorStore((state) => state.selectedBlockId);
  const selected = page && selectedId ? findBlock(page, selectedId)?.block : undefined;
  const tab = useSettingsTab((state) => state.tab);
  const setTab = useSettingsTab((state) => state.setTab);

  return (
    <Tabs
      labelledBy={labelledBy}
      activeId={tab}
      onActiveChange={setTab}
      tabs={[
        {
          id: 'block',
          label: t('editor.settingsTabs.block'),
          content: selected ? (
            <>
              <p className="properties__selected">
                {t('editor.selectedBlock', { name: blockName(selected, i18n.language) })}
              </p>
              {onMode && <DrawHere onMode={onMode} />}
              <p className="properties__help">
                <HelpLink article="blocks" />
              </p>
              <ReviewBox key={`review-${selected.id}`} block={selected} />
              {/* A fresh panel per block, so nothing typed for one block shows on another. */}
              <PropertiesPanel key={selected.id} block={selected} />
            </>
          ) : (
            <p className="empty-state">{t('editor.settingsEmpty')}</p>
          ),
        },
        { id: 'theme', label: t('editor.settingsTabs.theme'), content: <ThemePanel /> },
        { id: 'voice', label: t('editor.settingsTabs.voice'), content: <VoicePanel /> },
        { id: 'visitor', label: t('editor.settingsTabs.visitor'), content: <VisitorView /> },
        {
          id: 'editor',
          label: t('editor.settingsTabs.editor'),
          content: <EditorPrefsPanel projectId={projectId} />,
        },
      ]}
    />
  );
}

/** The settings on their own, beside a page (tests, and places without the sections). */
export function SettingsPanel({
  onMode,
}: {
  onMode?: (mode: EditorMode) => void;
} = {}) {
  const { t } = useTranslation();
  const headingId = useId();
  return (
    <aside
      aria-labelledby={headingId}
      className="editor-panel editor-panel--settings"
      data-focus-fallback
    >
      <h2 id={headingId} className="editor-panel__title" tabIndex={-1} data-focus-fallback-target>
        {t('editor.settings')}
      </h2>
      <SettingsContent labelledBy={headingId} onMode={onMode} />
    </aside>
  );
}
