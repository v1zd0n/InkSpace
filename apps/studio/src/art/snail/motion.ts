/** Whether less motion is asked for: in "Достъпност" or by the system. */
export function lessMotion(): boolean {
  if (typeof document === 'undefined') return true;
  return (
    document.documentElement.dataset.motion === 'reduced' ||
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}
