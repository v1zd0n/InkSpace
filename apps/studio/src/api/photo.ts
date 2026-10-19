import { type Sketch, sketchSchema } from '@ssb/sketch';

import { api, ApiError, type Schemas, unwrap } from './client';

/** What the vision service found in a photo; the sketch is checked against the sketch format. */
export type PhotoSketch = Omit<Schemas['PhotoSketch'], 'sketch'> & { sketch: Sketch };

/** Photos go smaller: quicker to send, and plenty for pen lines on a sheet. */
export const maxPhotoSide = 2400;
export const photoTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** The largest photo the API takes. */
export const maxPhotoBytes = 12 * 1024 * 1024;

const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * The photo the right way up (by the camera's orientation) and at most `maxSide` pixels a side,
 * as a JPEG. Where the browser cannot decode it (an old browser, or a HEIC photo some phones
 * make), it goes as it is and the API says whether it can read it.
 */
export async function preparePhoto(file: Blob, maxSide = maxPhotoSide): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.9);
    });
    return jpeg ?? file;
  } finally {
    bitmap.close();
  }
}

/**
 * Sends a photo of a paper sketch to the API (A22) and returns the strokes found in it. The
 * sketch must match the sketch format, or the answer is refused (`invalid_sketch`).
 */
export async function readSketchPhoto(
  projectId: string,
  photo: Blob,
  signal?: AbortSignal,
): Promise<PhotoSketch> {
  const result = unwrap(
    await api.POST('/projects/{projectId}/sketch/photo', {
      params: { path: { projectId } },
      // The generated type calls the file a string (binary); the form takes the Blob itself.
      body: { file: photo as unknown as string },
      bodySerializer: (body) => {
        const form = new FormData();
        const file = body.file as unknown as Blob;
        form.append('file', file, `sketch.${extensions[file.type] ?? 'jpg'}`);
        return form;
      },
      signal,
    }),
  );
  const sketch = sketchSchema.safeParse(result.sketch);
  if (!sketch.success) throw new ApiError(502, 'invalid_sketch');
  return { ...result, sketch: sketch.data };
}
