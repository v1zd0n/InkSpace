import { type Sketch, sketchSvg } from '@ssb/sketch';

import { drawSketch } from './drawSketch';

/**
 * The sheet as a picture for an AI model that reads pictures (A23): a PNG at half size (640 ×
 * 900 for the usual sheet), the lines as on the canvas on white. Where the browser cannot draw
 * one, an SVG of the same lines.
 */
export function sketchPicture(sketch: Sketch, scale = 0.5): string {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(sketch.width * scale);
  canvas.height = Math.round(sketch.height * scale);
  const context = canvas.getContext('2d');
  if (context) {
    drawSketch(
      context,
      sketch,
      null,
      { scale, scrollLeft: 0, scrollTop: 0, pixelRatio: 1, tremor: false },
      { width: canvas.width, height: canvas.height },
    );
    // White behind the lines, as on the sheet (the canvas itself is transparent).
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = 'destination-over';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const png = canvas.toDataURL('image/png');
    if (png.startsWith('data:image/png')) return png;
  }
  return `data:image/svg+xml;base64,${btoa(sketchSvg(sketch))}`;
}
