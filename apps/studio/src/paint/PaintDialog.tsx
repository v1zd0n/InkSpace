import { type ReactNode, type RefObject, useEffect, useId, useRef } from 'react';

import { useFocusWrap } from '../components/useFocusWrap';

/**
 * A native modal dialog of the paint mode: focus moves in (to `initialFocus`, else the first
 * control), stays inside, Escape closes, and focus goes back where it was.
 */
export function PaintDialog({
  open,
  title,
  description,
  onClose,
  initialFocus,
  className,
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose(): void;
  initialFocus?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  useFocusWrap(dialogRef, open);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      openerRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      (
        initialFocus?.current ??
        dialog.querySelector<HTMLElement>('input, textarea, select, button')
      )?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
      openerRef.current = null;
    }
  }, [open, initialFocus]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      className={`dialog ${className ?? ''}`}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <h2 id={titleId} className="dialog__title">
        {title}
      </h2>
      {description && <p id={descriptionId}>{description}</p>}
      {open && children}
    </dialog>
  );
}
