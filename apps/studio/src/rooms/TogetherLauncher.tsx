import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useAssistantStore } from '../editor/assistant/assistantStore';
import { useRoom } from './roomSession';

export const togetherLauncherId = 'together-launcher';
export const togetherPanelId = 'together-panel';

/**
 * The button of "Заедно" in the corner beside the assistant's: it opens the panel of drawing
 * with friends in place of the sections (closing the assistant's chat, which takes that place
 * too). While a room is open it says so in its name.
 */
export function TogetherLauncher() {
  const { t } = useTranslation();
  const open = useRoom((state) => state.panelOpen);
  const live = useRoom((state) => state.phase === 'live');
  const here = useRoom((state) => state.here.length);
  const label = live ? t('rooms.launcherLive', { count: here }) : t('rooms.launcher');

  return (
    <button
      id={togetherLauncherId}
      type="button"
      className="chat-launcher together-launcher"
      data-open={open}
      data-live={live}
      aria-label={label}
      title={label}
      aria-expanded={open}
      aria-controls={togetherPanelId}
      onClick={() => {
        if (!open) useAssistantStore.getState().setOpen(false);
        useRoom.getState().setPanelOpen(!open);
      }}
    >
      <Users className="icon" aria-hidden="true" />
      {live && (
        <span className="together-launcher__count" aria-hidden="true">
          {here}
        </span>
      )}
    </button>
  );
}
