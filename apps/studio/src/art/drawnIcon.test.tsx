import { render } from '@testing-library/react';
import { Pencil } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { DrawnIcon } from './DrawnIcon';
import { drawnIcon } from './drawnIcons';

describe('drawn icons', () => {
  it('has the drawings of the sections, the sketch and the editor', () => {
    for (const name of [
      'mode-blocks',
      'mode-sketch',
      'mode-paint',
      'mode-settings',
      'dock-move',
      'sketch-pen',
      'sketch-gesture',
      'sketch-convert',
      'undo',
      'redo',
      'editor-publish',
      'editor-time-machine',
      'device-desktop',
      'device-tablet',
      'device-phone',
    ]) {
      expect(drawnIcon(name), name).toBeDefined();
    }
    expect(drawnIcon('nothing-here')).toBeUndefined();
  });

  it('shows the drawing with the line icon kept for high contrast, both hidden from screen readers', () => {
    const { container } = render(<DrawnIcon name="sketch-pen" icon={Pencil} size="large" />);
    const box = container.querySelector('.drawn-icon')!;
    expect(box).toHaveAttribute('aria-hidden', 'true');
    expect(box).toHaveAttribute('data-size', 'large');
    expect(box.querySelector('img')).toHaveAttribute('alt', '');
    expect(box.querySelector('svg.drawn-icon__line')).not.toBeNull();
  });

  it('is the line icon alone where there is no drawing', () => {
    const { container } = render(<DrawnIcon name="nothing-here" icon={Pencil} />);
    expect(container.querySelector('.drawn-icon')).toBeNull();
    expect(container.querySelector('svg.icon')).toHaveAttribute('aria-hidden', 'true');
  });
});
