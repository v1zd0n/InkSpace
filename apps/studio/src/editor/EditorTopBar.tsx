import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Logo } from '../components/Logo';
import { PageHeading } from '../components/PageHeading';
import { DisplaySettingsButton } from '../display/DisplaySettings';
import { ProjectNav } from '../layout/ProjectNav';
import { paths } from '../paths';
import { DescribeButton } from './describe/DescribeDialog';
import { DeviceSwitch } from './DeviceSwitch';
import { HistoryControls } from './HistoryControls';
import { PublishButton } from './publish/PublishButton';
import { VoiceButton } from './voice/VoiceControl';
import { SaveStatusText } from './save/SaveStatus';

interface EditorTopBarProps {
  projectId: string;
  projectName: string;
}

export function EditorTopBar({ projectId, projectName }: EditorTopBarProps) {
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
          <PageHeading className="editor-topbar__title">{projectName}</PageHeading>
        </div>
      </div>
      <ProjectNav projectId={projectId} />
      <div className="editor-topbar__tools">
        <SaveStatusText />
        <DisplaySettingsButton compact />
        <DescribeButton />
        <VoiceButton />
        <HistoryControls />
        <DeviceSwitch />
        <PublishButton projectId={projectId} />
      </div>
    </header>
  );
}
