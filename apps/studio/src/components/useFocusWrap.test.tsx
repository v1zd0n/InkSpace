import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';

import { tabbableIn, useFocusWrap } from './useFocusWrap';

function Box({ active = true }: { active?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusWrap(ref, active);
  return (
    <div ref={ref}>
      <button type="button">Първи</button>
      <button type="button" disabled>
        Изключен
      </button>
      <input aria-label="Поле" />
      <button type="button" tabIndex={-1}>
        Пропуснат
      </button>
      <button type="button">Последен</button>
    </div>
  );
}

describe('useFocusWrap', () => {
  it('finds what Tab reaches, in order', () => {
    render(<Box />);
    const root = screen.getByRole('button', { name: 'Първи' }).parentElement!;
    expect(
      tabbableIn(root).map((element) => element.textContent || element.getAttribute('aria-label')),
    ).toEqual(['Първи', 'Поле', 'Последен']);
  });

  it('wraps Tab from the last control to the first, and Shift+Tab back', () => {
    render(<Box />);
    const first = screen.getByRole('button', { name: 'Първи' });
    const last = screen.getByRole('button', { name: 'Последен' });
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('leaves Tab alone in the middle and when it is not active', () => {
    const { unmount } = render(<Box />);
    const field = screen.getByRole('textbox', { name: 'Поле' });
    field.focus();
    expect(fireEvent.keyDown(field, { key: 'Tab' })).toBe(true);
    unmount();

    render(<Box active={false} />);
    const last = screen.getByRole('button', { name: 'Последен' });
    last.focus();
    expect(fireEvent.keyDown(last, { key: 'Tab' })).toBe(true);
    expect(last).toHaveFocus();
  });
});
