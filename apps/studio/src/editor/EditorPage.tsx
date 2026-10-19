import { useTranslation } from 'react-i18next';

import { useDocumentTitle } from '../components/useDocumentTitle';
import { useProjectData } from '../projects/loaders';
import { useSketchImportOnOpen } from '../sketch/sketchImport';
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

/** The editor frame: top bar, blocks panel, page preview and settings panel. */
export function EditorPage() {
  const { t } = useTranslation();
  const { project } = useProjectData();
  useDocumentTitle(t('editor.documentTitle', { name: project.name }));
  useSelectionAnnouncements();
  useHistoryShortcuts();
  useReviewShortcut();
  useDescribeShortcut();
  useAutosave();
  useSketchImportOnOpen(project.id);

  return (
    <div className="editor">
      <VoiceController projectId={project.id} />
      <EditorTopBar projectId={project.id} projectName={project.name} />
      <ConflictNotice />
      <DescribeDialog projectId={project.id} />
      <MoveProvider>
        <div className="editor__workspace">
          <BlocksPanel />
          <PreviewArea />
          <SettingsPanel />
        </div>
      </MoveProvider>
    </div>
  );
}
