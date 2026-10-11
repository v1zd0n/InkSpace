import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { autosaver, useSaveStatus } from './autosave';
import { ConflictNotice } from './ConflictNotice';

const liveText = (politeness = 'polite') =>
  document.getElementById(`ssb-live-${politeness}`)?.textContent ?? '';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ConflictNotice', () => {
  it('shows nothing without a conflict', () => {
    const { container } = render(<ConflictNotice />);
    expect(container).toBeEmptyDOMElement();
  });

  it('explains the conflict and keeps the changes on the new version', async () => {
    useSaveStatus.setState({ status: 'conflict', conflicts: ['page'] });
    const resolve = vi.spyOn(autosaver, 'resolveConflict').mockResolvedValue(true);
    const user = userEvent.setup();
    render(<ConflictNotice />);

    const notice = screen.getByRole('region', { name: 'Страницата е променена другаде' });
    expect(within(notice).getByText(/Вашите промени са запазени тук\./)).toBeInTheDocument();
    await user.click(
      within(notice).getByRole('button', { name: 'Запази моите промени върху новата версия' }),
    );
    expect(resolve).toHaveBeenCalledWith('keep');
    await waitFor(() =>
      expect(liveText()).toBe('Вашите промени са пренесени върху новата версия и се записват.'),
    );
  });

  it('says so loudly when the changes cannot be kept', async () => {
    useSaveStatus.setState({ status: 'conflict', conflicts: ['site'] });
    vi.spyOn(autosaver, 'resolveConflict').mockResolvedValue(false);
    const user = userEvent.setup();
    render(<ConflictNotice />);
    expect(screen.getByText(/вашите промени по темата/)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Запази моите промени върху новата версия' }),
    );
    // The same words also go to the live region, so look inside the notice only.
    const notice = screen.getByRole('region', { name: 'Страницата е променена другаде' });
    expect(await within(notice).findByText(/не пасват на новата версия/)).toBeInTheDocument();
    await waitFor(() => expect(liveText('assertive')).toMatch(/не пасват на новата версия/));
  });

  it('asks before it discards the changes', async () => {
    useSaveStatus.setState({ status: 'conflict', conflicts: ['page'] });
    const resolve = vi.spyOn(autosaver, 'resolveConflict').mockResolvedValue(true);
    const user = userEvent.setup();
    render(<ConflictNotice />);
    await user.click(screen.getByRole('button', { name: 'Отхвърли моите промени' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Да отхвърля ли вашите промени?' });
    expect(resolve).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Отхвърли моите промени' }));
    expect(resolve).toHaveBeenCalledWith('discard');
  });
});
