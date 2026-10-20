import { type RefObject, useEffect, useEffectEvent } from 'react';

import { useFocusWrap } from '../components/useFocusWrap';

/**
 * A native modal dialog that is open while it is on the page: focus goes to `focus` (a selector)
 * inside it, stays inside, and returns to where it was when the dialog goes away.
 */
export function useModal(ref: RefObject<HTMLDialogElement | null>, focus: string) {
  useFocusWrap(ref, true);
  const focusFirst = useEffectEvent((dialog: HTMLDialogElement) => {
    dialog.querySelector<HTMLElement>(focus)?.focus();
  });
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    focusFirst(dialog);
    return () => {
      if (dialog.open) dialog.close();
      if (opener?.isConnected) opener.focus();
    };
  }, [ref]);
}
