import { useTranslation } from 'react-i18next';

import { useDocumentTitle } from '../components/useDocumentTitle';
import { useProjectData } from '../projects/loaders';
import { SketchWorkspace } from '../sketch/SketchWorkspace';
import { useEditorMode } from './editorMode';
import { BlocksPanel, PreviewArea, SettingsPanel } from './EditorPanels';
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
 * The editor frame: the top bar and one of three workspaces – the blocks (blocks panel, page
 * preview, settings panel), the sketch of the page, or the painting of pictures for it.
 */
export function EditorPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  const [mode, setMode] = useEditorMode();
  const title = mode === 'sketch' ? t('sketch.title', { name: project.name }) : project.name;
  useDocumentTitle(
    mode === 'sketch'
      ? t('sketch.documentTitle', { name: project.name })
      : t('editor.documentTitle', { name: project.name }),
  );
  useSelectionAnnouncements();
  useHistoryShortcuts(mode === 'blocks');
  useReviewShortcut();
  useDescribeShortcut();
  useAutosave();

  return (
    <div className="editor" data-mode={mode}>
      <VoiceController projectId={project.id} />
      <EditorTopBar projectId={project.id} title={title} mode={mode} onMode={setMode} />
      <ConflictNotice />
      <DescribeDialog projectId={project.id} />
      {mode === 'sketch' ? (
        <SketchWorkspace projectId={project.id} onBuilt={() => setMode('blocks')} />
      ) : (
        <MoveProvider>
          <div className="editor__workspace">
            <BlocksPanel />
            <PreviewArea />
            <SettingsPanel />
          </div>
        </MoveProvider>
      )}
    </div>
  );
}
