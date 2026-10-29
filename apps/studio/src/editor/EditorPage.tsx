import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useDocumentTitle } from '../components/useDocumentTitle';
import { useProjectData } from '../projects/loaders';
import { PaintWorkspace } from '../paint/PaintWorkspace';
import { SketchWorkspace } from '../sketch/SketchWorkspace';
import { useEditorMode } from './editorMode';
import { resetDrawing } from '../paint/drawings/drawingConductor';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { useAssistantStore } from './assistant/assistantStore';
import { AssistantLauncher, AssistantWindow } from './assistant/AssistantWindow';
import { Dock } from './dock/Dock';
import { BlocksContent, PreviewArea, SettingsContent } from './EditorPanels';
import { DescribeDialog, useDescribeShortcut } from './describe/DescribeDialog';
import { EditorTopBar } from './EditorTopBar';
import { MoveProvider } from './move/MoveProvider';
import { useReviewShortcut } from './review/Review';
import { ConflictNotice } from './save/ConflictNotice';
import { useAutosave } from './save/SaveStatus';
import { useHistoryShortcuts } from './useHistory';
import { useSelectionAnnouncements } from './useSelectionAnnouncements';
import { VoiceController } from './voice/VoiceControl';

/**
 * The editor frame: the top bar, the site in the middle and its sections beside it – the blocks,
 * the sketch and the painting (opening one is working on the site that way) and the settings.
 */
export function EditorPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const [mode, setMode] = useEditorMode();
  const title =
    mode === 'sketch'
      ? t('sketch.title', { name: project.name })
      : mode === 'paint'
        ? t('paint.title', { name: project.name })
        : project.name;
  useDocumentTitle(
    t(
      mode === 'sketch'
        ? 'sketch.documentTitle'
        : mode === 'paint'
          ? 'paint.documentTitle'
          : 'editor.documentTitle',
      { name: project.name },
    ),
  );
  useSelectionAnnouncements();
  const assistantOpen = useAssistantStore((state) => state.open);
  // Leaving the project forgets the assistant's conversation, proposals and drawing.
  useEffect(
    () => () => {
      useAssistantStore.getState().reset();
      resetDrawing();
    },
    [project.id],
  );
  // The assistant opens the paint mode when it draws.
  useEffect(() => {
    usePaintBridge.getState().setOpenPaint(() => setMode('paint'));
    return () => usePaintBridge.getState().setOpenPaint(null);
  }, [setMode]);
  useHistoryShortcuts(mode === 'blocks');
  useReviewShortcut();
  useDescribeShortcut();
  useAutosave();

  return (
    <div className="editor" data-mode={mode}>
      <VoiceController projectId={project.id} />
      <EditorTopBar projectId={project.id} title={title} mode={mode} />
      <ConflictNotice />
      <DescribeDialog projectId={project.id} />
      <MoveProvider>
        <Dock
          mode={mode}
          onMode={setMode}
          blocks={(titleId) => <BlocksContent labelledBy={titleId} />}
          settings={(titleId) => <SettingsContent labelledBy={titleId} onMode={setMode} />}
          corner={<AssistantLauncher />}
          cover={<AssistantWindow />}
          covered={assistantOpen}
        >
          {mode === 'sketch' ? (
            <SketchWorkspace projectId={project.id} />
          ) : mode === 'paint' ? (
            <PaintWorkspace projectId={project.id} siteName={project.name} />
          ) : (
            <PreviewArea />
          )}
        </Dock>
      </MoveProvider>
    </div>
  );
}
