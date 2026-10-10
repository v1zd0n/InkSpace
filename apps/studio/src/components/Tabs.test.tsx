import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { Tabs } from './Tabs';

function renderTabs() {
  const user = userEvent.setup();
  render(
    <>
      <h2 id="panel-title">Блокове</h2>
      <Tabs
        labelledBy="panel-title"
        tabs={[
          { id: 'layers', label: 'Слоеве', content: <p>Дърво</p> },
          { id: 'add', label: 'Добави блок', content: <p>Библиотека</p> },
          { id: 'help', label: 'Помощ', content: <p>Съвети</p> },
        ]}
      />
    </>,
  );
  return user;
}

describe('Tabs', () => {
  it('shows the first tab and names the tab list', () => {
    renderTabs();

    expect(screen.getByRole('tablist', { name: 'Блокове' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Слоеве' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Слоеве' })).toHaveTextContent('Дърво');
    expect(screen.queryByText('Библиотека')).not.toBeVisible();
  });

  it('keeps only the selected tab in the Tab order', async () => {
    const user = renderTabs();

    await user.tab();
    expect(screen.getByRole('tab', { name: 'Слоеве' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Добави блок' })).toHaveAttribute('tabindex', '-1');
  });

  it('moves with the arrow keys and wraps around', async () => {
    const user = renderTabs();
    await user.tab();

    await user.keyboard('{ArrowRight}');
    const add = screen.getByRole('tab', { name: 'Добави блок' });
    expect(add).toHaveFocus();
    expect(add).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Библиотека')).toBeVisible();

    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Помощ' })).toHaveFocus();
  });

  it('jumps to the first and last tab with Home and End', async () => {
    const user = renderTabs();
    await user.tab();

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Помощ' })).toHaveFocus();

    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Слоеве' })).toHaveFocus();
  });

  it('selects a tab on click', async () => {
    const user = renderTabs();

    await user.click(screen.getByRole('tab', { name: 'Помощ' }));

    expect(screen.getByRole('tab', { name: 'Помощ' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Съвети')).toBeVisible();
  });
});
