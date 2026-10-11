import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { ConfirmDialog } from './ConfirmDialog';

function Harness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Изтрий снимката
      </button>
      <ConfirmDialog
        open={open}
        title="Да изтрия ли блока?"
        description="Снимката ще бъде изтрита."
        confirmLabel="Изтрий"
        cancelLabel="Отказ"
        onConfirm={() => {
          onConfirm();
          setOpen(false);
        }}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

describe('ConfirmDialog', () => {
  it('opens as a named alert dialog with focus on the safe choice', async () => {
    const user = userEvent.setup();
    render(<Harness onConfirm={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Изтрий снимката' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Да изтрия ли блока?' });
    expect(dialog).toHaveAccessibleDescription('Снимката ще бъде изтрита.');
    expect(screen.getByRole('button', { name: 'Отказ' })).toHaveFocus();
  });

  it('cancels with the Cancel button and gives focus back', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);
    const opener = screen.getByRole('button', { name: 'Изтрий снимката' });

    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Отказ' }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('cancels with Escape', async () => {
    const user = userEvent.setup();
    render(<Harness onConfirm={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Изтрий снимката' }));

    const dialog = screen.getByRole('alertdialog');
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));

    await vi.waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('confirms with the confirm button', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<Harness onConfirm={onConfirm} />);

    await user.click(screen.getByRole('button', { name: 'Изтрий снимката' }));
    await user.click(screen.getByRole('button', { name: 'Изтрий' }));

    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
