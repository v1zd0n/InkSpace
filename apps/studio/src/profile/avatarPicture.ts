/** The side of a profile picture in pixels: sharp on big screens, small to keep. */
export const avatarSide = 256;

/** The biggest picture people may choose (it is made small before it is kept). */
export const maxChosenBytes = 10 * 1024 * 1024;

/** The square in the middle of a picture of this size. */
export function squareCrop(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}

type Decoded = CanvasImageSource & { width: number; height: number; close?: () => void };

/**
 * A chosen picture as a profile picture: the square in its middle, 256 × 256, WebP (PNG in
 * browsers that cannot write WebP). Null when the file is not a picture the browser can read.
 */
export async function avatarPicture(
  file: Blob,
  decode: (file: Blob) => Promise<Decoded> = (blob) => createImageBitmap(blob),
): Promise<Blob | null> {
  if (!file.type.startsWith('image/') || file.size > maxChosenBytes) return null;
  let image: Decoded;
  try {
    image = await decode(file);
  } catch {
    return null;
  }
  const { x, y, side } = squareCrop(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = avatarSide;
  canvas.height = avatarSide;
  canvas.getContext('2d')?.drawImage(image, x, y, side, side, 0, 0, avatarSide, avatarSide);
  image.close?.();
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.9));
}
