import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useDisplayStore } from '../display/displayStore';
import { LoadingPage } from './StatusPages';

describe('the loading screen', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('says it is loading, and a pencil sketches a site while the words beside it change', () => {
    vi.useFakeTimers();
    const { container } = render(<LoadingPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Зареждане…');
    expect(container.querySelectorAll('animate, animateMotion').length).toBeGreaterThan(0);

    expect(screen.getByText('Острим моливите…')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1600));
    expect(screen.getByText('Разстиламе хартията…')).toBeInTheDocument();
    // The drawing and the changing words are for the eyes only.
    expect(screen.getByText('Разстиламе хартията…')).toHaveAttribute('aria-hidden', 'true');
  });

  it('lies still, drawn, for people who asked for less motion', () => {
    vi.useFakeTimers();
    useDisplayStore.getState().change({ reducedMotion: true });
    const { container } = render(<LoadingPage />);
    expect(container.querySelectorAll('animate, animateMotion')).toHaveLength(0);
    expect(container.querySelector('.loading-sketch__line')).toHaveAttribute(
      'stroke-dashoffset',
      '0',
    );
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.getByText('Острим моливите…')).toBeInTheDocument();
  });
});
