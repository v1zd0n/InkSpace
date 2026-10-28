import type { LucideIcon } from 'lucide-react';

import { drawnIcon } from './drawnIcons';

/**
 * A drawn icon where there is one, else the line icon. Both are in the page when there is a
 * drawing: high contrast shows the line icon, which is clearer. Only for the eyes: the button
 * or label around it says what it is.
 */
export function DrawnIcon({
  name,
  icon: Icon,
  size,
}: {
  name: string;
  icon: LucideIcon;
  /** How big the drawing is shown: small in buttons of text, large where it stands alone. */
  size?: 'small' | 'large';
}) {
  const src = drawnIcon(name);
  if (!src) return <Icon className="icon" aria-hidden="true" />;
  return (
    <span className="drawn-icon" data-size={size ?? 'small'} aria-hidden="true">
      <img className="drawn-icon__picture" src={src} alt="" />
      <Icon className="icon drawn-icon__line" aria-hidden="true" />
    </span>
  );
}
