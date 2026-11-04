import { useEffect, useEffectEvent, useRef } from 'react';
import { flushSync } from 'react-dom';

import { useRoom } from './roomSession';
import { togetherLauncherId, togetherPanelId } from './TogetherLauncher';
import { TogetherPanel } from './TogetherPanel';

/**
 * The panel "Заедно" in the editor, in place of the column of sections: the focus goes to its
 * title when it opens, and Escape or its close button closes it with the focus back on its
 * button in the corner.
 */
export function TogetherCover({
  startTitle,
  onStart,
}: {
  startTitle: string;
  onStart(title: string): Promise<void>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('h2')?.focus();
  }, []);

  const close = () => {
    // The sections and the button come back first, so the focus has somewhere to go.
    flushSync(() => useRoom.getState().setPanelOpen(false));
    document.getElementById(togetherLauncherId)?.focus();
  };

  // Escape in the panel closes it (not while a dialog opened from it is open).
  const onEscape = useEffectEvent(close);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !ref.current?.contains(event.target as Node)) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      onEscape();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div id={togetherPanelId} ref={ref} className="together-cover">
      <TogetherPanel startTitle={startTitle} onStart={onStart} onClose={close} />
    </div>
  );
}
