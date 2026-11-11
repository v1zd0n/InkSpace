import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { lessMotion } from './motion';
import { Snail } from './Snail';
import { moveDuration, snailMoves } from './snailMoves';

/** The cell the picture shows, from how far its sheet is moved. */
function shown(container: HTMLElement) {
  const sheet = container.querySelector<HTMLImageElement>('.snail__sheet')!;
  const [x = '0', y = '0'] = sheet.style.translate.split(' ');
  return {
    column: 0 - parseFloat(x) / 25,
    row: 0 - parseFloat(y) / 25,
    src: sheet.getAttribute('src'),
  };
}

describe('the snail', () => {
  afterEach(() => {
    delete document.documentElement.dataset.motion;
    vi.useRealTimers();
  });

  it('is decoration, hidden from screen readers', () => {
    const { container } = render(<Snail feeling="proud" />);
    const box = container.querySelector('.snail')!;
    expect(box).toHaveAttribute('aria-hidden', 'true');
    expect(box.querySelector('img')).toHaveAttribute('alt', '');
    expect(shown(container)).toMatchObject({ column: 1, row: 1 });
    expect(shown(container).src).toContain('snail-10');
  });

  it('faces left when flipped', () => {
    const { container } = render(<Snail feeling="happy" flip />);
    expect(container.querySelector('.snail')).toHaveAttribute('data-flip', 'true');
  });

  it('plays the moves, then rests on the last frame', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const { container } = render(<Snail play={['wave']} />);
    expect(shown(container)).toMatchObject({ column: 0, row: 0 });
    act(() => vi.advanceTimersByTime(250));
    expect(shown(container)).toMatchObject({ column: 2, row: 0 });
    act(() => vi.advanceTimersByTime(moveDuration(snailMoves.wave)));
    expect(shown(container)).toMatchObject({ column: 3, row: 1 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shows a calm still frame with less motion', () => {
    document.documentElement.dataset.motion = 'reduced';
    expect(lessMotion()).toBe(true);
    const { container } = render(<Snail play={['crawlSide', 'talk']} />);
    expect(shown(container)).toMatchObject({ column: 0, row: 2 });
    expect(shown(container).src).toContain('snail-07');
  });
});
