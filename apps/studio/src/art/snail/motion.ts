/** Whether less motion is asked for: in "Достъпност" or by the system. */
export function lessMotion(): boolean {
  if (typeof document === 'undefined') return true;
  return (
    document.documentElement.dataset.motion === 'reduced' ||
    globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

/** The clips: WebM (VP9) with transparency. */
const clipType = 'video/webm; codecs="vp09.00.10.08"';

/**
 * Whether this browser shows the clips with their transparency. Safari plays WebM without it
 * (a black square), so it gets the still pictures.
 */
export function clipsPlay(): boolean {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return false;
  const agent = navigator.userAgent;
  if (/Safari\//.test(agent) && !/Chrom(e|ium)\/|Edg\/|Android/.test(agent)) return false;
  const video = document.createElement('video');
  return typeof video.canPlayType === 'function' && video.canPlayType(clipType) !== '';
}
