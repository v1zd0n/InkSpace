import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { previewScale, useElementSize } from './previewScale';

describe('previewScale', () => {
  it('shrinks a device that does not fit, and never enlarges one that does', () => {
    expect(previewScale(640, 1280)).toBe(0.5);
    expect(previewScale(800, 390)).toBe(1);
    expect(previewScale(768, 768)).toBe(1);
  });

  it('also fits the height when it is known, rounded down', () => {
    expect(previewScale(1280, 1280, 400, 800)).toBe(0.5);
    expect(previewScale(640, 1280, 2000, 800)).toBe(0.5);
    expect(previewScale(1000, 768, 700, 1024)).toBe(0.683);
    expect(previewScale(1000, 768, 0, 1024)).toBe(1);
  });

  it('keeps the real size while the space is not known', () => {
    expect(previewScale(0, 1280)).toBe(1);
    expect(previewScale(-5, 1280)).toBe(1);
  });
});

describe('useElementSize', () => {
  const original = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = original;
  });

  function Probe() {
    const ref = useRef<HTMLDivElement>(null);
    const { width, height } = useElementSize(ref);
    return <div ref={ref}>{`size ${width} ${height}`}</div>;
  }

  it('follows the size the observer reports, and stops when unmounted', () => {
    let report: (entries: unknown[]) => void = () => {};
    const disconnect = vi.fn();
    globalThis.ResizeObserver = class {
      constructor(callback: (entries: unknown[]) => void) {
        report = callback;
      }
      observe() {}
      unobserve() {}
      disconnect = disconnect;
    } as unknown as typeof ResizeObserver;

    const { unmount } = render(<Probe />);
    const element = screen.getByText('size 0 0');
    act(() => report([{ contentRect: { width: 640, height: 480 } }]));
    expect(screen.getByText('size 640 480')).toBeInTheDocument();

    // Without an entry the element's own size is used.
    Object.defineProperty(element, 'clientWidth', { value: 300, configurable: true });
    Object.defineProperty(element, 'clientHeight', { value: 200, configurable: true });
    act(() => report([]));
    expect(screen.getByText('size 300 200')).toBeInTheDocument();

    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
