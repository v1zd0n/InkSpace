import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Logo } from '../components/Logo';
import { WorkspaceButton } from '../workspace/WorkspaceDialog';
import { CommandPalette } from '../workspace/CommandPalette';
import { GitHubButton } from '../github/GitHubButton';
import { PageHeading } from '../components/PageHeading';
import { NotificationsButton } from '../friends/NotificationsButton';
import { DisplaySettingsButton } from '../display/DisplaySettings';
import { ProjectNav } from '../layout/ProjectNav';
import { paths } from '../paths';
import { DescribeButton } from './describe/DescribeDialog';
import { DeviceSwitch } from './DeviceSwitch';
import type { EditorMode } from './editorMode';
import { HistoryControls } from './HistoryControls';
import { PagesMenu } from './pages/PagesMenu';
import { ShortcutsButton } from './ShortcutsDialog';
import { PublishButton } from './publish/PublishButton';
import { VoiceButton } from './voice/VoiceControl';
import { SaveStatusText } from './save/SaveStatus';

interface EditorTopBarProps {
  projectId: string;
  /** The page's main heading: the project, or what is done to it in this mode. */
  title: string;
  mode: EditorMode;
}

/**
 * The editor's bar: back to the projects, the title, the project's tabs and the tools (the way of
 * working on the site is chosen in the sections beside it). The page's history and preview device belong to the blocks;
 * the sketch and the painting have their own in their tool panels.
 */
export function EditorTopBar({ projectId, title, mode }: EditorTopBarProps) {
  const { t } = useTranslation();

  return (
    // Named, so it differs from the header of the site in the preview (two banners otherwise).
    <header className="editor-topbar" aria-label={t('editor.topBar')}>
      <div className="editor-topbar__start">
        <Link to={paths.projects} className="editor-topbar__back">
          <ArrowLeft className="icon" aria-hidden="true" />
          <span className="visually-hidden">{t('common.backToProjects')}</span>
        </Link>
        <Logo showName={false} />
        <div className="editor-topbar__titles">
          <span className="editor-topbar__eyebrow" aria-hidden="true">
            {t('app.name')}
          </span>
          <PageHeading className="editor-topbar__title">{title}</PageHeading>
        </div>
        <PagesMenu projectId={projectId} />
      </div>
      <ProjectNav projectId={projectId} />
      <div className="editor-topbar__tools">
        <CommandPalette />
        <GitHubButton projectId={projectId} />
        <SaveStatusText />
        <WorkspaceButton />
        <DisplaySettingsButton compact />
        <DescribeButton />
        <ShortcutsButton />
        <VoiceButton />
        {mode === 'blocks' && <HistoryControls />}
        {mode === 'blocks' && <DeviceSwitch />}
        <NotificationsButton />
        <PublishButton projectId={projectId} />
      </div>
    </header>
  );
}
