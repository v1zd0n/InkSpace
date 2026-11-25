import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clipsPlay, lessMotion } from './motion';
import { Snail } from './Snail';
import { snailMoves } from './snailMoves';

/** What the snail shows: a clip (video) or a still picture, and its file. */
function shown(container: HTMLElement) {
  const picture = container.querySelector<HTMLElement>('.snail__picture')!;
  return {
    tag: picture.tagName.toLowerCase(),
    src: picture.getAttribute('src') ?? '',
    loop: (picture as HTMLVideoElement).loop,
  };
}

describe('the snail', () => {
  beforeEach(() => {
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
  });

  afterEach(() => {
    delete document.documentElement.dataset.motion;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('is decoration, hidden from screen readers', () => {
    const { container } = render(<Snail feeling="proud" />);
    const box = container.querySelector('.snail')!;
    expect(box).toHaveAttribute('aria-hidden', 'true');
    expect(box.querySelector('img')).toHaveAttribute('alt', '');
    expect(shown(container)).toMatchObject({ tag: 'img' });
    expect(shown(container).src).toContain('proud');
  });

  it('faces left when flipped', () => {
    const { container } = render(<Snail feeling="happy" flip />);
    expect(container.querySelector('.snail')).toHaveAttribute('data-flip', 'true');
  });

  it('plays the clip of a move, muted, with its still frame as the poster', () => {
    const { container } = render(<Snail play={['talk']} />);
    const video = container.querySelector('video')!;
    expect(shown(container)).toMatchObject({ tag: 'video', loop: true });
    expect(video.src).toContain('talk');
    expect(video.muted).toBe(true);
    expect(video.getAttribute('poster')).toContain('talk');
  });

  it('plays the moves one after another, then rests on the last', () => {
    const { container } = render(<Snail play={['crawl', 'wave']} />);
    expect(shown(container)).toMatchObject({ tag: 'video', loop: false });
    expect(shown(container).src).toContain('crawl');
    act(() => {
      fireEvent.ended(container.querySelector('video')!);
    });
    expect(shown(container)).toMatchObject({ tag: 'video', loop: false });
    expect(shown(container).src).toContain('wave');
  });

  it('holds a still gesture for its time, then goes on', () => {
    vi.useFakeTimers();
    const { container } = render(<Snail play={['startle', 'idle']} />);
    expect(shown(container)).toMatchObject({ tag: 'img' });
    expect(shown(container).src).toContain('startled');
    act(() => vi.advanceTimersByTime(snailMoves.startle.ms));
    expect(shown(container).src).toContain('idle');
  });

  it('shows the still frame when the clip fails to load', () => {
    const { container } = render(<Snail play={['think']} />);
    act(() => {
      fireEvent.error(container.querySelector('video')!);
    });
    expect(shown(container)).toMatchObject({ tag: 'img' });
    expect(shown(container).src).toContain('think');
  });

  it('shows still frames where the clips cannot play, and still goes on', () => {
    vi.mocked(HTMLMediaElement.prototype.canPlayType).mockReturnValue('');
    expect(clipsPlay()).toBe(false);
    vi.useFakeTimers();
    const { container } = render(<Snail play={['crawl', 'wave']} />);
    expect(shown(container)).toMatchObject({ tag: 'img' });
    expect(shown(container).src).toContain('crawl');
    act(() => vi.advanceTimersByTime(snailMoves.crawl.ms));
    expect(shown(container).src).toContain('wave');
  });

  it('shows a calm still frame with less motion', () => {
    document.documentElement.dataset.motion = 'reduced';
    expect(lessMotion()).toBe(true);
    const { container } = render(<Snail play={['crawl', 'talk']} />);
    expect(shown(container)).toMatchObject({ tag: 'img' });
    expect(shown(container).src).toContain('talk');
  });
});
