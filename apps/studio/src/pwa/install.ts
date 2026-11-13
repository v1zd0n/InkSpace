import { create } from 'zustand';

/** What Chrome, Edge and Samsung Internet hand over when the studio can be installed. */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallState {
  /** The browser's offer, kept until it is used; null where the browser makes none. */
  offer: InstallPromptEvent | null;
}

export const useInstall = create<InstallState>(() => ({ offer: null }));

/**
 * Keeps the browser's offer to install the studio, instead of its own small banner, so the menu
 * can show "Инсталирай" only where installing works. Returns how to stop.
 */
export function watchInstall(
  win: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
) {
  const offered = (event: Event) => {
    event.preventDefault();
    useInstall.setState({ offer: event as InstallPromptEvent });
  };
  const installed = () => useInstall.setState({ offer: null });
  win.addEventListener('beforeinstallprompt', offered);
  win.addEventListener('appinstalled', installed);
  return () => {
    win.removeEventListener('beforeinstallprompt', offered);
    win.removeEventListener('appinstalled', installed);
  };
}

/** Asks the browser to install the studio. An offer works once, so it is forgotten after. */
export async function install(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const { offer } = useInstall.getState();
  if (!offer) return 'unavailable';
  useInstall.setState({ offer: null });
  await offer.prompt();
  const { outcome } = await offer.userChoice;
  return outcome;
}
