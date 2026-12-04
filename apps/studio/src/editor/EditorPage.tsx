import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';

import { useDocumentTitle } from '../components/useDocumentTitle';
import { useProjectData } from '../projects/loaders';
import { PaintWorkspace } from '../paint/PaintWorkspace';
import { SketchWorkspace } from '../sketch/SketchWorkspace';
import { useEditorMode } from './editorMode';
import { useEditorPrefs } from './editorPrefs';
import { resetDrawing } from '../paint/drawings/drawingConductor';
import { usePaintBridge } from '../paint/drawings/paintBridge';
import { useEditorRoom } from '../rooms/editorRoom';
import { useRoom } from '../rooms/roomSession';
import { TogetherCover } from '../rooms/TogetherCover';
import { TogetherLauncher } from '../rooms/TogetherLauncher';
import { takeTemplatePainting } from '../wizard/templatePictures';
import { useAssistantStore } from './assistant/assistantStore';
import { AssistantLauncher, AssistantWindow } from './assistant/AssistantWindow';
import { TemplateArtStatus } from '../wizard/TemplateArtStatus';
import { BuildShowBar, BuildShowPlayer } from './assistant/BuildShow';
import { paintSite, useSiteArt } from './assistant/siteArt';
import { Dock } from './dock/Dock';
import { BlocksContent, PreviewArea, SettingsContent } from './EditorPanels';
import { DescribeDialog, useDescribeShortcut } from './describe/DescribeDialog';
import { EditorTopBar } from './EditorTopBar';
import { EditorTour } from './tour/EditorTour';
import { WorkspaceDialog } from '../workspace/WorkspaceDialog';
import { tourSeen, useTour } from './tour/tourSteps';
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
  // Where the editor opens: as people chose, read once, so choosing again changes the next time.
  const [start] = useState(() => useEditorPrefs.getState().start);
  const [mode, setMode] = useEditorMode(start);
  const size = useEditorPrefs((state) => state.size);
  // The size people chose for the editor (styles/editor.css), only while it is open.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.editorSize = size;
    return () => {
      delete root.dataset.editorSize;
    };
  }, [size]);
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
  const togetherOpen = useRoom((state) => state.panelOpen);
  const { start: startRoom } = useEditorRoom(project.id);
  // The assistant's chat and "Заедно" take the same place: opening one closes the other.
  useEffect(() => {
    if (assistantOpen) useRoom.getState().setPanelOpen(false);
  }, [assistantOpen]);
  // Leaving the project forgets the assistant's conversation, proposals and drawing (pictures
  // still being painted for it go on and are saved to it, without their card).
  useEffect(
    () => () => {
      useAssistantStore.getState().reset();
      resetDrawing();
      useSiteArt.setState({ source: null });
    },
    [project.id],
  );
  // The assistant opens the paint mode when it draws.
  useEffect(() => {
    usePaintBridge.getState().setOpenPaint(() => setMode('paint'));
    return () => usePaintBridge.getState().setOpenPaint(null);
  }, [setMode]);
  // From "Разкажи на охлюва": the snail's chat opens, making a site (the address forgets it).
  const [search, setSearch] = useSearchParams();
  const fromSnail = search.get('snail') === 'site';
  useEffect(() => {
    if (!fromSnail) return;
    useAssistantStore.getState().setSiteMode(true);
    useAssistantStore.getState().setOpen(true);
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('snail');
        return next;
      },
      { replace: true },
    );
  }, [fromSnail, setSearch]);
  // From "Нов сайт" with a template: the snail paints the template's pictures again for this
  // site, over their places in the preview (the address forgets it; the work is taken once).
  // The work starts once; the chat and its card are opened again when the editor is mounted
  // twice in a row (React's strict mode in development resets the assistant in between).
  const paintPictures = search.get('snail') === 'paint';
  const paintingFor = useRef<string | null>(null);
  useEffect(() => {
    if (!paintPictures) return;
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('snail');
        return next;
      },
      { replace: true },
    );
    if (paintingFor.current !== project.id) {
      const slots = takeTemplatePainting(project.id);
      if (!slots) return;
      paintingFor.current = project.id;
      void paintSite(project.id, slots, [project.homePageId]);
    }
    useAssistantStore.getState().setOpen(true);
    useSiteArt.setState({ source: 'template' });
  }, [paintPictures, project.id, project.homePageId, setSearch]);
  // The welcome, once in this browser (not for tests and automated browsers).
  useEffect(() => {
    if (import.meta.env.MODE === 'test' || navigator.webdriver) return;
    if (!tourSeen() && !useAssistantStore.getState().siteMode) useTour.getState().start();
  }, []);
  useHistoryShortcuts(mode === 'blocks');
  useReviewShortcut();
  useDescribeShortcut();
  useAutosave();

  return (
    <div className="editor" data-mode={mode}>
      <VoiceController projectId={project.id} />
      {/* The snail builds in front of people, in every view of the editor. */}
      <BuildShowPlayer />
      <BuildShowBar />
      <EditorTopBar projectId={project.id} title={title} mode={mode} />
      <TemplateArtStatus key={project.id} projectId={project.id} />
      <ConflictNotice />
      <DescribeDialog projectId={project.id} />
      <EditorTour />
      <WorkspaceDialog projectId={project.id} />
      <MoveProvider>
        <Dock
          mode={mode}
          onMode={setMode}
          blocks={(titleId) => <BlocksContent labelledBy={titleId} />}
          settings={(titleId) => (
            <SettingsContent labelledBy={titleId} onMode={setMode} projectId={project.id} />
          )}
          corner={
            <>
              <TogetherLauncher />
              <AssistantLauncher />
            </>
          }
          cover={
            togetherOpen ? (
              <TogetherCover
                startTitle={t('rooms.start.defaultName', { name: project.name })}
                onStart={startRoom}
              />
            ) : (
              <AssistantWindow />
            )
          }
          covered={assistantOpen || togetherOpen}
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
