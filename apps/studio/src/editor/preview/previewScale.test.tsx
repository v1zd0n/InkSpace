import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { previewScale, useElementWidth } from './previewScale';

describe('previewScale', () => {
  it('shrinks a device that does not fit, and never enlarges one that does', () => {
    expect(previewScale(640, 1280)).toBe(0.5);
    expect(previewScale(800, 390)).toBe(1);
    expect(previewScale(768, 768)).toBe(1);
  });

  it('keeps the real size while the space is not known', () => {
    expect(previewScale(0, 1280)).toBe(1);
    expect(previewScale(-5, 1280)).toBe(1);
  });
});

describe('useElementWidth', () => {
  const original = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = original;
  });

  function Probe() {
    const ref = useRef<HTMLDivElement>(null);
    const width = useElementWidth(ref);
    return <div ref={ref}>{`width ${width}`}</div>;
  }

  it('follows the size the observer reports, and stops when unmounted', () => {
    let report = () => {};
    const disconnect = vi.fn();
    globalThis.ResizeObserver = class {
      constructor(callback: () => void) {
        report = callback;
      }
      observe() {}
      unobserve() {}
      disconnect = disconnect;
    } as unknown as typeof ResizeObserver;

    const { unmount } = render(<Probe />);
    expect(screen.getByText('width 0')).toBeInTheDocument();
    const element = screen.getByText('width 0');
    Object.defineProperty(element, 'clientWidth', { value: 640, configurable: true });
    act(() => report());
    expect(screen.getByText('width 640')).toBeInTheDocument();

    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
