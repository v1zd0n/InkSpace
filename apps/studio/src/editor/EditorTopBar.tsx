import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { PageHeading } from '../components/PageHeading';
import { ProjectNav } from '../layout/ProjectNav';
import { paths } from '../paths';
import { DeviceSwitch } from './DeviceSwitch';
import { HistoryControls } from './HistoryControls';
import { SaveStatusText } from './save/SaveStatus';

interface EditorTopBarProps {
  projectId: string;
  projectName: string;
}

export function EditorTopBar({ projectId, projectName }: EditorTopBarProps) {
  const { t } = useTranslation();

  return (
    <header className="editor-topbar">
      <div className="editor-topbar__start">
        <Link to={paths.projects} className="editor-topbar__back">
          {t('common.backToProjects')}
        </Link>
        <PageHeading className="editor-topbar__title">{projectName}</PageHeading>
      </div>
      <ProjectNav projectId={projectId} />
      <div className="editor-topbar__tools">
        <SaveStatusText />
        <HistoryControls />
        <DeviceSwitch />
        {/* Publishing arrives together with the compiler and hosting (B5, B7). */}
        <button type="button" className="button button--primary" disabled>
          {t('editor.publish')}
        </button>
      </div>
    </header>
  );
}
